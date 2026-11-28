import { buildSealChallenge } from '../challenge'
import { sealKey, unsealKey, type SignMessage } from './kavach'
import { base64ToBytes, bytesToBase64, decryptBytes, encryptBytes, sha256Hex } from './crypto'

/**
 * Vault flows shared by the browser (Privy wallet), the MCP server and live tests.
 * Encryption and decryption happen here, on the caller's side: the server only
 * ever stores and returns ciphertext.
 */

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.message || data.reason || data.error || `HTTP ${res.status}`) as Error & {
      status?: number
      code?: string
    }
    err.status = res.status
    err.code = data.error
    throw err
  }
  return data
}

/** Seal memories for a consent token and scope. Must be the token owner while ALIVE. */
export async function sealMemories(params: {
  baseUrl?: string
  summoningPass: string
  tokenId: string
  scope: string
  /** Text memories, or raw bytes (spec 10: a voice sample) */
  text?: string
  bytes?: Uint8Array
  ownerAddress: string
  signMessage: SignMessage
  filename?: string
}) {
  const plaintext = params.bytes ?? new TextEncoder().encode(params.text ?? '')
  if (plaintext.length === 0) throw new Error('Nothing to seal')

  // 1. Key into Kavach under hasValidPass(:userAddress, token, scope), no owner
  const { vaultId, masterKey } = await sealKey({
    ownerAddress: params.ownerAddress,
    signMessage: params.signMessage,
    summoningPass: params.summoningPass,
    consentTokenId: params.tokenId,
    scope: params.scope,
  })

  // 2. Encrypt locally; the key never leaves this process
  const { iv, ciphertext } = await encryptBytes(masterKey, plaintext)

  // 3. Owner signs this exact upload
  const sha256 = await sha256Hex(ciphertext)
  const challenge = buildSealChallenge(params.tokenId, params.scope, vaultId, sha256, Math.floor(Date.now() / 1000))
  const signature = await params.signMessage(challenge)

  return postJson(`${params.baseUrl ?? ''}/api/vault/seal`, {
    tokenId: params.tokenId,
    scope: params.scope,
    vaultId,
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(ciphertext),
    filename: params.filename ?? 'memories.txt',
    signature,
    challenge,
  })
}

/** Open a vault as the grantee of a valid pass. Returns the plaintext. */
export async function openVault(params: {
  baseUrl?: string
  passId: string
  scope: string
  granteeAddress: string
  signMessage: SignMessage
}): Promise<string> {
  return new TextDecoder().decode(await openVaultBytes(params))
}

/** Open a vault and return the raw plaintext bytes (spec 10: the owner's voice sample) */
export async function openVaultBytes(params: {
  baseUrl?: string
  passId: string
  scope: string
  granteeAddress: string
  signMessage: SignMessage
}): Promise<Uint8Array> {
  const base = params.baseUrl ?? ''

  // 1. Gate: single-use nonce, grantee signature, valid pass with this scope
  const { nonce, challenge } = await postJson(`${base}/api/vault/nonce`, { passId: params.passId, scope: params.scope })
  const sealed = await postJson(`${base}/api/vault/sealed`, {
    passId: params.passId,
    scope: params.scope,
    nonce,
    challenge,
    signature: await params.signMessage(challenge),
  })

  // 2. Kavach checks hasValidPass for this signer on-chain before releasing the key
  const masterKey = await unsealKey({
    requester: params.granteeAddress,
    signMessage: params.signMessage,
    vaultId: sealed.vaultId,
  })

  // 3. Decrypt locally and check integrity
  const ciphertext = base64ToBytes(sealed.ciphertext)
  if ((await sha256Hex(ciphertext)) !== sealed.sha256) throw new Error('Sealed data failed its integrity check')
  return decryptBytes(masterKey, base64ToBytes(sealed.iv), ciphertext)
}
