import { NextRequest, NextResponse } from 'next/server'
import { createPublicClient, http, type Address } from 'viem'
import { chain, rpcUrl } from '@/lib/chain'
import { summoningPassAbi } from '@/generated/abis'
import { isOn } from '@config/features'
import { readRecording, recordedPass } from '@/lib/provenance'

/**
 * Spec 13: check a recording. POST the file's bytes (any content type). Returns:
 *  - its Content Credentials, validated with DNR's root as the only trust anchor
 *  - whether it is declared AI-generated, and the pass and consent token it names
 *  - whether its manifest hash is on chain, under the same pass, and whether that pass is valid now
 * Nothing is stored.
 */

export const maxDuration = 30
const MAX_BYTES = 8 * 1024 * 1024
const client = createPublicClient({ chain, transport: http(rpcUrl) })

export async function POST(req: NextRequest) {
  if (!isOn('provenance')) return NextResponse.json({ error: 'not_enabled' }, { status: 404 })
  const bytes = new Uint8Array(await req.arrayBuffer())
  if (bytes.length === 0 || bytes.length > MAX_BYTES) return NextResponse.json({ error: 'invalid_file', message: 'Send one recording, up to 8 MB' }, { status: 400 })

  try {
    const check = await readRecording(bytes)
    const onchainPass = check.manifestHash ? await recordedPass(check.manifestHash) : null
    const claimedPass = check.summoning?.passId
    const passMatches = onchainPass !== null && claimedPass !== undefined && onchainPass.toString() === claimedPass
    let passValidNow: boolean | null = null
    if (onchainPass !== null) {
      passValidNow = (await client.readContract({
        address: process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address,
        abi: summoningPassAbi,
        functionName: 'isValid',
        args: [onchainPass],
      })) as boolean
    }
    const verified = check.state === 'Trusted' && check.aiGenerated && !!check.summoning && passMatches
    return NextResponse.json({ verified, ...check, recordedOnChain: onchainPass !== null, onchainPassId: onchainPass?.toString() ?? null, passMatches, passValidNow })
  } catch (error) {
    console.error('Recording check failed:', error)
    return NextResponse.json({ error: 'internal_error' }, { status: 500 })
  }
}
