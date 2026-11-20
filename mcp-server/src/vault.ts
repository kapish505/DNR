/**
 * Read a sealed vault as the grantee, server-side.
 *
 * Same flow as the web app's openVault:
 *   1. the vault gate checks a single-use nonce, the grantee's signature, isValid and scope
 *      and returns the ciphertext
 *   2. Lighthouse Kavach checks SummoningPass.hasValidPass(grantee, token, scope) on-chain
 *      before releasing the key shards
 *   3. AES-256-GCM decryption happens here; plaintext never passes through the gate
 */

import * as kavach from '@lighthouse-web3/kavach'
import type { PrivateKeyAccount } from 'viem/accounts'

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = (await res.json().catch(() => ({}))) as Record<string, any>
  if (!res.ok) {
    throw new VaultError(data.error || `http_${res.status}`, data.message || data.reason || `HTTP ${res.status}`)
  }
  return data
}

export class VaultError extends Error {
  constructor(public code: string, message: string) {
    super(message)
  }
}

const b64 = (s: string) => new Uint8Array(Buffer.from(s, 'base64'))

export async function readVault(params: {
  vaultGateUrl: string
  passId: string
  scope: string
  grantee: PrivateKeyAccount
}): Promise<{ text: string; consentTokenId: string; vaultId: string }> {
  const sign = (message: string) => params.grantee.signMessage({ message })

  // 1. Gate
  const { nonce, challenge } = await postJson(`${params.vaultGateUrl}/api/vault/nonce`, {
    passId: params.passId,
    scope: params.scope,
  })
  const sealed = await postJson(`${params.vaultGateUrl}/api/vault/sealed`, {
    passId: params.passId,
    scope: params.scope,
    nonce,
    challenge,
    signature: await sign(challenge),
  })

  // 2. Kavach releases the key only if hasValidPass holds for this signer
  const auth = await kavach.getAuthMessage(params.grantee.address)
  if (auth.error || !auth.message) throw new VaultError('kavach_unavailable', 'Kavach auth message unavailable')
  const { shards, error } = await kavach.recoverShards(params.grantee.address, sealed.vaultId, await sign(auth.message), 3)
  if (error || !shards?.length) throw new VaultError('kavach_denied', 'Kavach denied access: no valid pass for this scope')
  const { masterKey, error: keyError } = await kavach.recoverKey(shards)
  if (keyError || !masterKey) throw new VaultError('kavach_denied', 'Kavach returned unusable key shards')

  // 3. Decrypt locally and check integrity
  const ciphertext = b64(sealed.ciphertext)
  const digest = Buffer.from(await crypto.subtle.digest('SHA-256', ciphertext)).toString('hex')
  if (digest !== sealed.sha256) throw new VaultError('integrity', 'Sealed data failed its integrity check')
  const key = await crypto.subtle.importKey('raw', new Uint8Array(Buffer.from(masterKey, 'hex')), 'AES-GCM', false, ['decrypt'])
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(sealed.iv) }, key, ciphertext)

  return { text: new TextDecoder().decode(plaintext), consentTokenId: sealed.consentTokenId, vaultId: sealed.vaultId }
}
