import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createPublicClient, http, recoverMessageAddress, zeroHash, type Address, type Hex } from 'viem'
import { chain, rpcUrl } from '@/lib/chain'
import { consentTokenAbi } from '@/generated/abis'
import { isOn } from '@config/features'
import { buildRulesChallenge } from '@/lib/privateRules'
import { storedRulesConditionMatch } from '@/lib/vault/condition'
import { getStoredConditions, VAULT_ID_PATTERN } from '@/lib/vault/kavach'
import { base64ToBytes, sha256Hex } from '@/lib/vault/crypto'
import { getJson, putJson, VaultNotConfiguredError } from '@/lib/vaultStore'

/**
 * Spec 11, AC2: a token's private rules (and their salt), encrypted in the owner's browser under a
 * Kavach key that only canReadRules(token, reader) releases: the owner or an heir. The server stores
 * ciphertext it cannot read, and only from the owner of a live token whose rules are private.
 */

export const maxDuration = 60

const client = createPublicClient({ chain, transport: http(rpcUrl) })
const CONSENT_TOKEN = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as Address
const path = (tokenId: string) => `rules/${tokenId}.json`

const schema = z.object({
  tokenId: z.string().regex(/^\d+$/),
  vaultId: z.string().regex(VAULT_ID_PATTERN),
  iv: z.string().min(1),
  ciphertext: z.string().min(1),
  signature: z.string().regex(/^0x[a-fA-F0-9]+$/),
  challenge: z.string().min(1),
})

export interface SealedRulesRecord {
  tokenId: string
  vaultId: string
  iv: string
  ciphertext: string
  commitment: Hex
  sealedBy: Address
  sealedAt: number
}

/** Owner, state and commitment from one multicall (one node answers), retried while a new token is unseen */
async function readToken(tokenId: bigint) {
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 2_000))
    const [owner, rules, commitment] = await client.multicall({
      contracts: [
        { address: CONSENT_TOKEN, abi: consentTokenAbi, functionName: 'ownerOf', args: [tokenId] },
        { address: CONSENT_TOKEN, abi: consentTokenAbi, functionName: 'getConsentRules', args: [tokenId] },
        { address: CONSENT_TOKEN, abi: consentTokenAbi, functionName: 'rulesCommitment', args: [tokenId] },
      ],
    })
    if (owner.status === 'success' && rules.status === 'success' && commitment.status === 'success')
      return { owner: owner.result as Address, state: Number(rules.result[4]), commitment: commitment.result as Hex }
  }
  return null
}

export async function POST(req: NextRequest) {
  if (!isOn('privateRules')) return NextResponse.json({ error: 'not_enabled' }, { status: 404 })
  try {
    const body = schema.parse(await req.json())
    const ciphertext = base64ToBytes(body.ciphertext)
    if (base64ToBytes(body.iv).length !== 12 || ciphertext.length === 0 || ciphertext.length > 4096)
      return NextResponse.json({ error: 'invalid_payload', message: 'Bad IV or ciphertext size' }, { status: 400 })

    const sha256 = await sha256Hex(ciphertext)
    const issuedAt = Number(body.challenge.split('|')[4])
    const now = Math.floor(Date.now() / 1000)
    if (!Number.isInteger(issuedAt) || body.challenge !== buildRulesChallenge(body.tokenId, body.vaultId, sha256, issuedAt) || issuedAt > now + 30 || now - issuedAt > 300)
      return NextResponse.json({ error: 'invalid_challenge', message: 'Challenge must be dnr-rules|tokenId|vaultId|sha256|issuedAt and fresh' }, { status: 400 })

    const signer = await recoverMessageAddress({ message: body.challenge, signature: body.signature as Hex })
    const token = await readToken(BigInt(body.tokenId))
    if (!token) return NextResponse.json({ error: 'token_not_found', message: `Consent token ${body.tokenId} does not exist` }, { status: 404 })
    if (signer.toLowerCase() !== token.owner.toLowerCase())
      return NextResponse.json({ error: 'unauthorized', message: 'Only the token owner can seal its rules' }, { status: 403 })
    if (token.state !== 0) return NextResponse.json({ error: 'token_not_alive', message: 'Rules can only be sealed while the owner is ALIVE' }, { status: 403 })
    if (token.commitment === zeroHash) return NextResponse.json({ error: 'rules_public', message: 'This token’s rules are public' }, { status: 400 })

    if (!storedRulesConditionMatch(await getStoredConditions(body.vaultId), CONSENT_TOKEN, body.tokenId))
      return NextResponse.json({ error: 'vault_condition_mismatch', message: 'The key is not sealed under canReadRules for this token' }, { status: 400 })

    const record: SealedRulesRecord = {
      tokenId: body.tokenId,
      vaultId: body.vaultId,
      iv: body.iv,
      ciphertext: body.ciphertext,
      commitment: token.commitment,
      sealedBy: signer,
      sealedAt: now,
    }
    const indexCid = await putJson(path(body.tokenId), record, { tokenId: body.tokenId, key: 'rules' })
    return NextResponse.json({ success: true, commitment: token.commitment, indexCid })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'validation_error', details: error.errors }, { status: 400 })
    if (error instanceof VaultNotConfiguredError) return NextResponse.json({ error: 'vault_not_configured', message: error.message }, { status: 503 })
    console.error('Private rules seal failed:', error)
    return NextResponse.json({ error: 'internal_error' }, { status: 500 })
  }
}

/** The sealed record (ciphertext only; Kavach decides who gets the key) */
export async function GET(req: NextRequest) {
  if (!isOn('privateRules')) return NextResponse.json({ error: 'not_enabled' }, { status: 404 })
  const tokenId = req.nextUrl.searchParams.get('tokenId') ?? ''
  if (!/^\d+$/.test(tokenId)) return NextResponse.json({ error: 'invalid_token' }, { status: 400 })
  try {
    const record = await getJson<SealedRulesRecord>(path(tokenId), { tokenId, key: 'rules' })
    if (!record) return NextResponse.json({ error: 'not_found' }, { status: 404 })
    return NextResponse.json({ record }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof VaultNotConfiguredError) return NextResponse.json({ error: 'vault_not_configured', message: error.message }, { status: 503 })
    return NextResponse.json({ error: 'internal_error' }, { status: 500 })
  }
}
