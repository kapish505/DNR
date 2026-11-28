import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import type { Address } from 'viem'
import { chain } from '@/lib/chain'
import { isOn } from '@config/features'
import { verifySessionToken } from '@/lib/sessionToken'
import { verifyPass } from '@/lib/passCheck'
import { base64ToBytes, bytesToBase64 } from '@/lib/vault/crypto'
import { MAX_REPLY_CHARS, speakInVoice, VoiceBusyError } from '@/lib/voiceClone'
import { provenanceConfigured, recordOnChain, signRecording } from '@/lib/provenance'

/**
 * Specs 10 and 13: one séance reply, spoken in the owner's own voice and signed.
 *
 * Only for a valid pass that includes the voice scope, checked with two RPC providers (a revoke
 * wins). The voice sample comes from the grantee's browser, which opened it from the vault (Kavach
 * released the key only for this pass). It is used for this one reply and not stored.
 * The reply is signed with C2PA (AI-generated, pass, token) and its manifest hash recorded on chain.
 * The pass is checked again after the audio is made, so a revoke during generation still silences it.
 */

export const maxDuration = 60

const schema = z.object({
  sessionToken: z.string(),
  text: z.string().min(1).max(MAX_REPLY_CHARS * 4),
  sample: z.string().min(1).max(2_000_000), // base64 WAV, ~1.4 MB
})

export async function POST(req: NextRequest, { params }: { params: { passId: string } }) {
  if (!isOn('ownVoice')) return NextResponse.json({ error: 'not_enabled' }, { status: 404 })
  if (!provenanceConfigured())
    return NextResponse.json({ error: 'voice_not_configured', message: 'Set C2PA_SIGNER_CERT_CHAIN, C2PA_SIGNER_KEY, PROVENANCE_RECORDER_KEY and NEXT_PUBLIC_DNR_REGISTRY' }, { status: 503 })
  if (!/^\d+$/.test(params.passId)) return NextResponse.json({ error: 'invalid_pass' }, { status: 400 })

  try {
    const body = schema.parse(await req.json())
    const session = verifySessionToken(body.sessionToken)
    if (!session || session.passId !== params.passId)
      return NextResponse.json({ error: 'session_invalid', message: 'Session token is invalid or expired' }, { status: 401 })

    const pass = await verifyPass(params.passId, { confirmInvalid: true })
    if (!pass.valid) return NextResponse.json({ error: 'pass_invalid', message: 'This pass is revoked or expired' }, { status: 403 })
    if (pass.grantee!.toLowerCase() !== session.grantee.toLowerCase())
      return NextResponse.json({ error: 'grantee_mismatch' }, { status: 403 })
    if (!pass.scopes?.includes('voice'))
      return NextResponse.json({ error: 'scope_missing', message: 'This pass does not include the voice scope' }, { status: 403 })

    const sample = base64ToBytes(body.sample)
    if (sample.length < 44 || String.fromCharCode(...sample.subarray(0, 4)) !== 'RIFF')
      return NextResponse.json({ error: 'invalid_sample', message: 'The voice sample must be a WAV file' }, { status: 400 })

    const consentTokenId = await consentTokenOf(BigInt(params.passId))
    const audio = await speakInVoice(body.text, sample, 45_000)
    const { signed, manifestHash } = await signRecording(audio, {
      passId: params.passId,
      consentTokenId: consentTokenId.toString(),
      consentToken: (process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS ?? '').toLowerCase(),
      summoningPass: (process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS ?? '').toLowerCase(),
      chainId: chain.id,
      registry: (process.env.NEXT_PUBLIC_DNR_REGISTRY ?? '').toLowerCase(),
    })

    // A revoke while the audio was being made silences it
    const still = await verifyPass(params.passId, { confirmInvalid: true })
    if (!still.valid) return NextResponse.json({ error: 'pass_invalid', message: 'The pass was revoked' }, { status: 403 })

    const recordTx = await recordOnChain(BigInt(params.passId), manifestHash)
    return NextResponse.json(
      { audio: bytesToBase64(signed), mimeType: 'audio/wav', manifestHash, recordTx },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'validation_error', details: error.errors }, { status: 400 })
    if (error instanceof VoiceBusyError)
      return NextResponse.json({ error: 'voice_busy', message: 'The voice is resting. This reply is shown as text.' }, { status: 503 })
    console.error('Voice reply failed:', error)
    return NextResponse.json({ error: 'internal_error' }, { status: 500 })
  }
}

async function consentTokenOf(passId: bigint): Promise<bigint> {
  const { createPublicClient, http } = await import('viem')
  const { rpcUrl } = await import('@/lib/chain')
  const { summoningPassAbi } = await import('@/generated/abis')
  const client = createPublicClient({ chain, transport: http(rpcUrl) })
  const details = await client.readContract({
    address: process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address,
    abi: summoningPassAbi,
    functionName: 'getPassDetails',
    args: [passId],
  })
  return details[0] as bigint
}
