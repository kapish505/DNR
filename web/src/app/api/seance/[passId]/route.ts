import { NextRequest, NextResponse } from 'next/server'
import { createPublicClient, http, Address, recoverMessageAddress, keccak256, toHex } from 'viem'
import { chain, rpcUrl } from '@/lib/chain'
import { z } from 'zod'
import { summoningPassAbi } from '@/generated/abis'
import { issueSessionToken, verifySessionToken } from '@/lib/sessionToken'
import { streamPersona, personaConfigured, PersonaNotConfiguredError, type Turn } from '@/lib/persona'

// Vercel Hobby allows up to 60s; the default 10s is too short for this route
export const maxDuration = 60

const VALIDITY_CHECK_INTERVAL_MS = 2000 // 2 seconds

const initSchema = z.object({
  passId: z.string().regex(/^\d+$/),
  granteeSignature: z.string().regex(/^0x[a-fA-F0-9]+$/),
  timestamp: z.number(),
})

const chatSchema = z.object({
  sessionToken: z.string(),
  messages: z.array(
    z.object({
      role: z.enum(['user', 'assistant']),
      content: z.array(z.object({ text: z.string() })),
    })
  ),
  // Plaintext the grantee's browser read from the vault with its own signed challenge.
  // The key is released only by Kavach after an on-chain hasValidPass check.
  memories: z.array(z.string().max(4000)).max(200).default([]),
})

const publicClient = createPublicClient({
  chain,
  transport: http(rpcUrl),
})

async function verifyPass(passId: string): Promise<{ valid: boolean; grantee?: Address }> {
  const isValid = await publicClient.readContract({
    address: process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address,
    abi: summoningPassAbi,
    functionName: 'isValid',
    args: [BigInt(passId)],
  })

  if (!isValid) {
    return { valid: false }
  }

  // Get grantee address
  const passDetails = await publicClient.readContract({
    address: process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address,
    abi: summoningPassAbi,
    functionName: 'getPassDetails',
    args: [BigInt(passId)],
  })

  return { valid: true, grantee: passDetails[1] }
}

export async function POST(req: NextRequest, { params }: { params: { passId: string } }) {
  try {
    const { passId } = params
    const body = await req.json()

    // Check if this is an init request (includes granteeSignature)
    if ('granteeSignature' in body) {
      const { granteeSignature, timestamp } = initSchema.parse({ passId, ...body })

      // Verify timestamp freshness (within 60 seconds)
      const now = Math.floor(Date.now() / 1000)
      if (Math.abs(now - timestamp) > 60) {
        return NextResponse.json(
          { error: 'timestamp_expired', message: 'Signature timestamp must be within 60 seconds' },
          { status: 401 }
        )
      }

      // Verify pass is valid
      const passCheck = await verifyPass(passId)
      if (!passCheck.valid) {
        return NextResponse.json(
          { error: 'pass_invalid', message: 'Summoning pass is not valid' },
          { status: 403 }
        )
      }

      // Verify grantee signature
      // Challenge: seance-init-{passId}-{timestamp}
      const challengeMessage = `seance-init-${passId}-${timestamp}`
      const messageHash = keccak256(toHex(challengeMessage))

      const recoveredAddress = await recoverMessageAddress({
        message: { raw: messageHash },
        signature: granteeSignature as `0x${string}`,
      })

      if (recoveredAddress.toLowerCase() !== passCheck.grantee!.toLowerCase()) {
        return NextResponse.json(
          {
            error: 'unauthorized_grantee',
            message: 'Signature does not match pass grantee',
            expectedGrantee: passCheck.grantee,
            recoveredAddress,
          },
          { status: 403 }
        )
      }

      // Auth successful - issue session token
      const sessionToken = issueSessionToken(passId, passCheck.grantee!)

      return NextResponse.json({
        success: true,
        sessionToken,
        passId,
        grantee: passCheck.grantee,
        message: 'Seance initialized',
      })
    }

    // This is a chat request
    const { sessionToken, messages, memories } = chatSchema.parse(body)

    // Verify session token
    const session = verifySessionToken(sessionToken)
    if (!session) {
      return NextResponse.json(
        { error: 'session_invalid', message: 'Session token is invalid or expired' },
        { status: 401 }
      )
    }

    // Ensure token matches passId
    if (session.passId !== passId) {
      return NextResponse.json(
        { error: 'session_mismatch', message: 'Session token does not match pass ID' },
        { status: 403 }
      )
    }

    // Re-verify pass is still valid
    const passCheck = await verifyPass(passId)
    if (!passCheck.valid) {
      return NextResponse.json(
        { type: 'revoked', message: 'Pass has been revoked or expired' },
        { status: 403 }
      )
    }

    // Ensure grantee matches
    if (passCheck.grantee!.toLowerCase() !== session.grantee.toLowerCase()) {
      return NextResponse.json(
        { error: 'grantee_mismatch', message: 'Session grantee does not match current pass grantee' },
        { status: 403 }
      )
    }

    // Scope check: chat needs the text scope
    const passDetails = await publicClient.readContract({
      address: process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address,
      abi: summoningPassAbi,
      functionName: 'getPassDetails',
      args: [BigInt(passId)],
    })
    
    const scopes = passDetails[3]

    // Refuse if pass lacks text scope
    if (!scopes.includes('text')) {
      return NextResponse.json(
        { error: 'scope_missing', message: 'Pass must include "text" scope for seance chat' },
        { status: 403 }
      )
    }

    // System prompt (sent as the model's system instruction, not as a user message)
    const systemPrompt = `You are a synthetic recreation of a person, consented under Summoning Pass #${passId}.

${
  memories.length > 0
    ? `You have access to these memories, released from the vault under this pass:\n${memories
        .map((m, i) => `${i + 1}. ${m}`)
        .join('\n')}`
    : 'No memories have been released to you. Say plainly that the vault holds nothing you can draw on, and do not invent any.'
}

IMPORTANT RULES:
- You are NOT the real person. You are a synthetic recreation based on consented data.
- Stay within the scope of the memories provided. Do not fabricate information.
- If asked about something not in the memories, say you don't have access to that information.
- Be respectful, warm, and thoughtful based on the tone of the memories.
- Every response MUST end with: "— Synthetic recreation, consented under Pass #${passId}"
- If the pass is revoked mid-conversation, you will stop immediately.`

    if (!personaConfigured()) {
      return NextResponse.json(
        { error: 'persona_not_configured', message: new PersonaNotConfiguredError().message },
        { status: 503 }
      )
    }

    // The conversation must start with a user turn
    const firstUser = messages.findIndex((m) => m.role === 'user')
    const conversation: Turn[] = (firstUser === -1 ? [] : messages.slice(firstUser)).map((m) => ({
      role: m.role,
      text: m.content.map((c) => c.text).join(''),
    }))
    if (conversation.length === 0) {
      return NextResponse.json({ error: 'validation_error', message: 'No user message to answer' }, { status: 400 })
    }

    // Stream the reply, re-checking the pass on-chain every 2 seconds
    const encoder = new TextEncoder()
    const send = (controller: ReadableStreamDefaultController, data: unknown) =>
      controller.enqueue(encoder.encode('data: ' + (typeof data === 'string' ? data : JSON.stringify(data)) + '\n\n'))
    let lastValidityCheck = Date.now()

    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const text of streamPersona(systemPrompt, conversation)) {
            const now = Date.now()
            if (now - lastValidityCheck >= VALIDITY_CHECK_INTERVAL_MS) {
              lastValidityCheck = now
              if (!(await verifyPass(passId)).valid) {
                send(controller, { type: 'revoked', message: 'Pass revoked or expired during the conversation' })
                controller.close()
                return
              }
            }
            send(controller, { type: 'text', text })
          }
          send(controller, '[DONE]')
          controller.close()
        } catch (error) {
          console.error('Persona streaming error:', error)
          send(controller, { type: 'error', message: error instanceof Error ? error.message : 'Unknown error' })
          controller.close()
        }
      },
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'validation_error', details: error.errors }, { status: 400 })
    }

    console.error('Seance API error:', error)
    return NextResponse.json(
      { error: 'internal_error', message: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
