import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createPublicClient, http, Address, recoverMessageAddress, zeroAddress } from 'viem'
import { chain, rpcUrl } from '@/lib/chain'
import { summoningPassAbi } from '@/generated/abis'
import { parseChallenge } from '@/lib/challenge'
import { nonceStore } from '@/lib/nonce-store'
import { KvNotConfiguredError } from '@/lib/kv'
import { bytesToBase64 } from '@/lib/vault/crypto'
import { getSealed, VaultNotConfiguredError, type SealCheck } from '@/lib/vaultStore'
import { buildSealChallenge } from '@/lib/challenge'
import { originalOwner } from '@/lib/pqChain'

/** Spec 12: an item read back from IPFS must carry its original owner's seal signature over this exact ciphertext */
const sealCheck: SealCheck = async (m) => {
  const issuedAt = Number(m.challenge.split('|')[5])
  if (m.challenge !== buildSealChallenge(m.tokenId, m.scope, m.vaultId, m.sha256, issuedAt)) return false
  const [signer, owner] = await Promise.all([
    recoverMessageAddress({ message: m.challenge, signature: m.signature as `0x${string}` }),
    originalOwner(BigInt(m.tokenId)),
  ])
  return !!owner && signer.toLowerCase() === owner.toLowerCase()
}

const requestSchema = z.object({
  passId: z.string().regex(/^\d+$/),
  scope: z.string().min(1).max(32),
  nonce: z.string().regex(/^[a-fA-F0-9]{64}$/),
  signature: z.string().regex(/^0x[a-fA-F0-9]+$/),
  challenge: z.string().min(1),
})

const publicClient = createPublicClient({ chain, transport: http(rpcUrl) })

/**
 * Details and validity in ONE multicall, so a single node answers both. A pass this node has
 * not seen yet (zero grantee: minted seconds ago, node a block behind) gets a brief retry; a
 * known pass that is revoked or expired is answered at once.
 */
async function readPass(passAddress: Address, passId: bigint) {
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 2_000))
    const [details, isValid] = await publicClient.multicall({
      contracts: [
        { address: passAddress, abi: summoningPassAbi, functionName: 'getPassDetails', args: [passId] },
        { address: passAddress, abi: summoningPassAbi, functionName: 'isValid', args: [passId] },
      ],
    })
    if (details.status === 'success' && isValid.status === 'success' && details.result[1] !== zeroAddress) {
      return { details: details.result, isValid: isValid.result }
    }
  }
  return null
}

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
    const pass = await readPass(passAddress, BigInt(passId))
    if (!pass) {
      return NextResponse.json({ error: 'pass_invalid', message: 'Summoning pass is revoked, expired or unknown' }, { status: 403 })
    }
    const { details, isValid } = pass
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
    const sealed = await getSealed(consentTokenId.toString(), scope, sealCheck)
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
