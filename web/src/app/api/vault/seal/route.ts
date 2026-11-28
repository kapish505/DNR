import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createPublicClient, http, Address, recoverMessageAddress } from 'viem'
import { chain, rpcUrl } from '@/lib/chain'
import { consentTokenAbi } from '@/generated/abis'
import { buildSealChallenge } from '@/lib/challenge'
import { storedConditionsMatch } from '@/lib/vault/condition'
import { getStoredConditions, VAULT_ID_PATTERN } from '@/lib/vault/kavach'
import { base64ToBytes, sha256Hex } from '@/lib/vault/crypto'
import { putSealed, VaultNotConfiguredError } from '@/lib/vaultStore'
import { ALL_SCOPES } from '@/lib/privateRules'

// Vercel Hobby allows up to 60s; the default 10s is too short for this route
export const maxDuration = 60

const MAX_CIPHERTEXT_BYTES = 1024 * 1024 // 1 MiB
const CHALLENGE_MAX_AGE_SECONDS = 300

const requestSchema = z.object({
  tokenId: z.string().regex(/^\d+$/),
  scope: z.string().min(1).max(32),
  vaultId: z.string().regex(VAULT_ID_PATTERN, 'vaultId must be a Kavach vault id'),
  iv: z.string().min(1), // base64, 12 bytes
  ciphertext: z.string().min(1), // base64
  filename: z.string().min(1).max(200),
  signature: z.string().regex(/^0x[a-fA-F0-9]+$/),
  challenge: z.string().min(1),
})

const publicClient = createPublicClient({ chain, transport: http(rpcUrl) })

/**
 * Owner and rules in ONE multicall, so a single node answers both. Separate calls can land on
 * different nodes behind a load-balanced RPC, and a node a block behind sees a just-minted token
 * as missing (empty rules). If the token is not visible yet, retry briefly before calling it missing.
 */
async function readToken(consentToken: Address, tokenId: bigint) {
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 2_000))
    const [owner, rules, commitment] = await publicClient.multicall({
      contracts: [
        { address: consentToken, abi: consentTokenAbi, functionName: 'ownerOf', args: [tokenId] },
        { address: consentToken, abi: consentTokenAbi, functionName: 'getConsentRules', args: [tokenId] },
        { address: consentToken, abi: consentTokenAbi, functionName: 'rulesCommitment', args: [tokenId] },
      ],
    })
    if (owner.status === 'success' && rules.status === 'success') {
      const [scopes, , , , state] = rules.result
      // Spec 11: a token with private rules stores no scopes; any known scope may be sealed, and a
      // pass for it exists only if the heirs prove it fits the rules
      const isPrivate = commitment.status === 'success' && BigInt(commitment.result as string) !== 0n
      return { owner: owner.result, scopes: isPrivate ? ALL_SCOPES : (scopes as readonly string[]), state }
    }
  }
  return null
}

/**
 * POST /api/vault/seal
 * Store memories the owner already encrypted in their browser.
 *
 * The server never sees the key or the plaintext. It accepts the ciphertext only if:
 *  - the owner's signature binds token, scope, vault id and the exact ciphertext, and is fresh
 *  - the signer owns the token, the token is ALIVE and the scope is consented
 *  - Kavach's stored rule for the vault is exactly hasValidPass(:userAddress, token, scope),
 *    with no owner who could bypass it
 */
export async function POST(req: NextRequest) {
  try {
    const body = requestSchema.parse(await req.json())
    const ciphertext = base64ToBytes(body.ciphertext)
    const iv = base64ToBytes(body.iv)
    if (iv.length !== 12 || ciphertext.length === 0 || ciphertext.length > MAX_CIPHERTEXT_BYTES) {
      return NextResponse.json({ error: 'invalid_payload', message: 'Bad IV or ciphertext size' }, { status: 400 })
    }

    // 1. Challenge binds this exact upload and is fresh
    const sha256 = await sha256Hex(ciphertext)
    // dnr-seal | tokenId | scope | vaultId | sha256 | issuedAt
    const issuedAt = Number(body.challenge.split('|')[5])
    const now = Math.floor(Date.now() / 1000)
    if (
      !Number.isInteger(issuedAt) ||
      body.challenge !== buildSealChallenge(body.tokenId, body.scope, body.vaultId, sha256, issuedAt) ||
      issuedAt > now + 30 ||
      now - issuedAt > CHALLENGE_MAX_AGE_SECONDS
    ) {
      return NextResponse.json(
        { error: 'invalid_challenge', message: 'Challenge must be dnr-seal|tokenId|scope|vaultId|sha256(ciphertext)|issuedAt and fresh' },
        { status: 400 }
      )
    }

    // 2. Signer owns the token
    const signer = await recoverMessageAddress({
      message: body.challenge,
      signature: body.signature as `0x${string}`,
    })
    const consentToken = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as Address
    const token = await readToken(consentToken, BigInt(body.tokenId))
    if (!token) {
      return NextResponse.json({ error: 'token_not_found', message: `Consent token ${body.tokenId} does not exist` }, { status: 404 })
    }
    const { owner: tokenOwner, scopes: consentScopes, state } = token
    if (signer.toLowerCase() !== tokenOwner.toLowerCase()) {
      return NextResponse.json({ error: 'unauthorized', message: 'Only the token owner can seal memories' }, { status: 403 })
    }

    // 3. Token is ALIVE and the scope is consented
    if (state !== 0) {
      return NextResponse.json({ error: 'token_not_alive', message: 'Memories can only be sealed while the owner is ALIVE' }, { status: 403 })
    }
    if (!consentScopes.includes(body.scope)) {
      return NextResponse.json({ error: 'scope_not_consented', message: `Scope "${body.scope}" is not in this token's consent rules` }, { status: 403 })
    }

    // 4. Kavach holds the key under exactly our rule, with no owner
    const stored = await getStoredConditions(body.vaultId)
    if (!storedConditionsMatch(stored, process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS!, body.tokenId, body.scope)) {
      return NextResponse.json(
        { error: 'vault_condition_mismatch', message: 'The vault key is not sealed under the hasValidPass rule for this token and scope' },
        { status: 400 }
      )
    }

    // 5. Store ciphertext and manifest
    const sealedAt = Math.floor(Date.now() / 1000)
    const keys = await putSealed(ciphertext, {
      tokenId: body.tokenId,
      scope: body.scope,
      vaultId: body.vaultId,
      iv: body.iv,
      filename: body.filename,
      sha256,
      size: ciphertext.length,
      sealedAt,
      sealedBy: signer,
      challenge: body.challenge,
      signature: body.signature,
    })

    return NextResponse.json({ success: true, tokenId: body.tokenId, scope: body.scope, vaultId: body.vaultId, sha256, size: ciphertext.length, sealedAt, stored: keys, indexCid: keys.indexCid })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'validation_error', details: error.errors }, { status: 400 })
    }
    if (error instanceof VaultNotConfiguredError) {
      return NextResponse.json({ error: 'vault_not_configured', message: error.message }, { status: 503 })
    }
    console.error('Vault seal error:', error)
    return NextResponse.json({ error: 'internal_error', message: error instanceof Error ? error.message : 'Unknown error' }, { status: 500 })
  }
}
