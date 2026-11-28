import type { Address, Hex } from 'viem'
import { buildRulesCondition } from '@/lib/vault/condition'
import { sealKeyUnder, unsealKey, type SignMessage } from '@/lib/vault/kavach'
import { base64ToBytes, bytesToBase64, decryptBytes, encryptBytes, sha256Hex } from '@/lib/vault/crypto'
import { buildRulesChallenge, commitRules, type PrivateRules, type SealedRules } from '@/lib/privateRules'

/** Spec 11, AC2, in the browser: seal the rules for the owner and heirs, and open them again */

const CONSENT_TOKEN = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as Address

export async function sealRules(p: { tokenId: bigint; rules: PrivateRules; salt: bigint; owner: string; signMessage: SignMessage }) {
  const tokenId = p.tokenId.toString()
  const { vaultId, masterKey } = await sealKeyUnder({
    ownerAddress: p.owner,
    signMessage: p.signMessage,
    condition: buildRulesCondition(CONSENT_TOKEN, tokenId),
  })
  const sealed: SealedRules = { version: 1, tokenId, ...p.rules, salt: p.salt.toString() }
  const { iv, ciphertext } = await encryptBytes(masterKey, new TextEncoder().encode(JSON.stringify(sealed)))
  const challenge = buildRulesChallenge(tokenId, vaultId, await sha256Hex(ciphertext), Math.floor(Date.now() / 1000))
  const res = await fetch('/api/private-rules', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tokenId, vaultId, iv: bytesToBase64(iv), ciphertext: bytesToBase64(ciphertext), challenge, signature: await p.signMessage(challenge) }),
  })
  const out = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(out.message || 'The rules could not be sealed'), { code: out.error })
  return { indexCid: out.indexCid as string | undefined }
}

/** Open the sealed rules as the owner or an heir, and check them against the commitment on chain */
export async function openRules(p: { tokenId: bigint; commitment: Hex; reader: string; signMessage: SignMessage }) {
  const res = await fetch(`/api/private-rules?tokenId=${p.tokenId}`, { cache: 'no-store' })
  if (res.status === 404) return null
  const out = await res.json()
  if (!res.ok) throw Object.assign(new Error(out.message || 'The sealed rules could not be loaded'), { code: out.error })
  const masterKey = await unsealKey({ requester: p.reader, signMessage: p.signMessage, vaultId: out.record.vaultId })
  const plain = await decryptBytes(masterKey, base64ToBytes(out.record.iv), base64ToBytes(out.record.ciphertext))
  const sealed = JSON.parse(new TextDecoder().decode(plain)) as SealedRules
  const salt = BigInt(sealed.salt)
  const rules: PrivateRules = { scopes: sealed.scopes, audience: sealed.audience, purpose: sealed.purpose }
  if (commitRules(rules, salt).toLowerCase() !== p.commitment.toLowerCase())
    throw new Error('The sealed rules do not match the commitment on chain. The owner changed them without sealing them again.')
  return { rules, salt }
}
