import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { PollyClient, SynthesizeSpeechCommand, VoiceId } from '@aws-sdk/client-polly'
import { createPublicClient, http, Address } from 'viem'
import { chain, rpcUrl } from '@/lib/chain'
import { summoningPassAbi } from '@/generated/abis'
import { verifySessionToken } from '@/lib/sessionToken'

// Vercel Hobby allows up to 60s; the default 10s is too short for this route
export const maxDuration = 30

const publicClient = createPublicClient({ chain, transport: http(rpcUrl) })

const requestSchema = z.object({
  passId: z.string().regex(/^\d+$/),
  sessionToken: z.string().min(1),
  text: z.string().min(1).max(3000),
  voice: z.nativeEnum(VoiceId).default(VoiceId.Joanna),
  engine: z.enum(['standard', 'neural']).default('neural'),
})

/**
 * POST /api/polly/synthesize
 * Synthesize speech from text using AWS Polly
 * 
 * Requires a seance session for a currently valid pass that includes the "voice" scope.
 * Stock Polly voices only; no voice cloning.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { passId, sessionToken, text, voice, engine } = requestSchema.parse(body)

    // Seance session must belong to this pass
    const session = verifySessionToken(sessionToken)
    if (!session || session.passId !== passId) {
      return NextResponse.json({ error: 'session_invalid', message: 'Seance session is invalid' }, { status: 401 })
    }

    // Pass must be valid now and include the voice scope
    const passAddress = process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address
    const [isValid, details] = await Promise.all([
      publicClient.readContract({ address: passAddress, abi: summoningPassAbi, functionName: 'isValid', args: [BigInt(passId)] }),
      publicClient.readContract({ address: passAddress, abi: summoningPassAbi, functionName: 'getPassDetails', args: [BigInt(passId)] }),
    ])
    if (!isValid) {
      return NextResponse.json({ type: 'revoked', message: 'Pass has been revoked or expired' }, { status: 403 })
    }
    if (details[1].toLowerCase() !== session.grantee.toLowerCase()) {
      return NextResponse.json({ error: 'grantee_mismatch', message: 'Session does not match the pass grantee' }, { status: 403 })
    }
    if (!details[3].includes('voice')) {
      return NextResponse.json({ error: 'scope_missing', message: 'This pass does not include the voice scope' }, { status: 403 })
    }

    // Check AWS credentials
    if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
      return NextResponse.json(
        { error: 'aws_not_configured', message: 'AWS credentials not configured' },
        { status: 500 }
      )
    }

    const polly = new PollyClient({
      region: process.env.AWS_BEDROCK_REGION || 'us-east-1',
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
      },
    })

    const command = new SynthesizeSpeechCommand({
      Text: text,
      VoiceId: voice,
      Engine: engine,
      OutputFormat: 'mp3',
    })

    const response = await polly.send(command)
    const audioStream = response.AudioStream

    if (!audioStream) {
      throw new Error('No audio stream returned')
    }

    // Convert stream to buffer
    const audioBuffer = Buffer.from(await audioStream.transformToByteArray())

    return new Response(audioBuffer, {
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': audioBuffer.length.toString(),
      },
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'validation_error', details: error.errors }, { status: 400 })
    }

    console.error('Polly synthesis error:', error)
    return NextResponse.json(
      { error: 'synthesis_failed', message: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
