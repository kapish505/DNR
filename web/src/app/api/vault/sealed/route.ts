import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createPublicClient, http, Address, recoverMessageAddress } from 'viem'
import { chain, rpcUrl } from '@/lib/chain'
import { summoningPassAbi } from '@/generated/abis'
import { parseChallenge } from '@/lib/challenge'
import { nonceStore } from '@/lib/nonce-store'
import { KvNotConfiguredError } from '@/lib/kv'
import { bytesToBase64 } from '@/lib/vault/crypto'
import { getSealed, VaultNotConfiguredError } from '@/lib/vaultStore'

const requestSchema = z.object({
  passId: z.string().regex(/^\d+$/),
  scope: z.string().min(1).max(32),
  nonce: z.string().regex(/^[a-fA-F0-9]{64}$/),
  signature: z.string().regex(/^0x[a-fA-F0-9]+$/),
  challenge: z.string().min(1),
})

const publicClient = createPublicClient({ chain, transport: http(rpcUrl) })

/**
 * POST /api/vault/sealed
 * Hand the sealed ciphertext to the grantee of a valid pass.
 *
 * This is defence in depth: the ciphertext is useless without its key, and the key is
 * released only by Kavach after it checks hasValidPass on-chain for the signer.
 * Here we additionally require a single-use nonce, the grantee's signature, a valid
 * pass, and the requested scope on that pass.
 */
export async function POST(req: NextRequest) {
  try {
    const { passId, scope, nonce, signature, challenge } = requestSchema.parse(await req.json())

    // 1. Challenge must bind this request
    let parsed
    try {
      parsed = parseChallenge(challenge)
    } catch (error) {
      return NextResponse.json({ error: 'invalid_challenge', message: error instanceof Error ? error.message : 'Invalid format' }, { status: 400 })
    }
    if (parsed.passId !== passId || parsed.scope !== scope || parsed.nonce !== nonce) {
      return NextResponse.json({ error: 'challenge_mismatch', message: 'Challenge does not match the request' }, { status: 400 })
    }

    // 2. Single-use nonce for this pass and scope
    const nonceCheck = await nonceStore.verify(nonce, passId, scope)
    if (!nonceCheck.valid) {
      return NextResponse.json({ error: 'invalid_nonce', reason: nonceCheck.reason }, { status: 401 })
    }

    // 3. Signer must be the pass grantee; the pass must be valid and include the scope
    const signer = await recoverMessageAddress({ message: challenge, signature: signature as `0x${string}` })
    const passAddress = process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address
    const [details, isValid] = await Promise.all([
      publicClient.readContract({ address: passAddress, abi: summoningPassAbi, functionName: 'getPassDetails', args: [BigInt(passId)] }),
      publicClient.readContract({ address: passAddress, abi: summoningPassAbi, functionName: 'isValid', args: [BigInt(passId)] }),
    ])
    const [consentTokenId, grantee, , passScopes] = details
    if (signer.toLowerCase() !== grantee.toLowerCase()) {
      return NextResponse.json({ error: 'unauthorized_grantee', message: 'Signature does not match the pass grantee' }, { status: 403 })
    }
    if (!isValid) {
      return NextResponse.json({ error: 'pass_invalid', message: 'Summoning pass is revoked, expired or unknown' }, { status: 403 })
    }
    if (!passScopes.includes(scope)) {
      return NextResponse.json({ error: 'scope_not_in_pass', message: `This pass does not include "${scope}"` }, { status: 403 })
    }

    // 4. Return ciphertext and the public parts of the manifest
    const sealed = await getSealed(consentTokenId.toString(), scope)
    if (!sealed) {
      return NextResponse.json({ error: 'not_found', message: `Nothing is sealed for "${scope}" on consent token ${consentTokenId}` }, { status: 404 })
    }

    return NextResponse.json({
      consentTokenId: consentTokenId.toString(),
      scope,
      vaultId: sealed.manifest.vaultId,
      iv: sealed.manifest.iv,
      sha256: sealed.manifest.sha256,
      ciphertext: bytesToBase64(sealed.ciphertext),
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'validation_error', details: error.errors }, { status: 400 })
    }
    if (error instanceof KvNotConfiguredError) {
      return NextResponse.json({ error: 'store_not_configured', message: error.message }, { status: 503 })
    }
    if (error instanceof VaultNotConfiguredError) {
      return NextResponse.json({ error: 'vault_not_configured', message: error.message }, { status: 503 })
    }
    console.error('Vault read error:', error)
    return NextResponse.json({ error: 'internal_error', message: error instanceof Error ? error.message : 'Unknown error' }, { status: 500 })
  }
}
