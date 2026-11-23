/**
 * Single-use nonces for vault access, held in the shared KV store
 * (Upstash Redis in production, in-memory locally).
 *
 * A nonce is bound to one passId + scope, lives for 2 minutes and is
 * consumed atomically on first use, so it can never be replayed.
 */

import { getKv } from './kv'

const TTL_SECONDS = 120

interface NonceEntry {
  passId: string
  scope: string
  issuedAt: number
}

const keyFor = (nonce: string) => `dnr:nonce:${nonce}`

function randomNonce(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export const nonceStore = {
  /** Issue a fresh nonce for passId + scope. */
  async generate(passId: string, scope: string): Promise<{ nonce: string; issuedAt: number }> {
    const nonce = randomNonce()
    const issuedAt = Math.floor(Date.now() / 1000)
    await getKv().setJson(keyFor(nonce), { passId, scope, issuedAt } satisfies NonceEntry, TTL_SECONDS)
    return { nonce, issuedAt }
  },

  /** Consume a nonce. Single use: a second call for the same nonce always fails. */
  async verify(
    nonce: string,
    passId: string,
    scope: string
  ): Promise<{ valid: boolean; issuedAt?: number; reason?: string }> {
    const entry = await getKv().takeJson<NonceEntry>(keyFor(nonce))
    if (!entry) return { valid: false, reason: 'nonce_not_found_or_used' }
    if (entry.passId !== passId) return { valid: false, reason: 'passId_mismatch' }
    if (entry.scope !== scope) return { valid: false, reason: 'scope_mismatch' }
    if (Math.floor(Date.now() / 1000) - entry.issuedAt > TTL_SECONDS) {
      return { valid: false, reason: 'nonce_expired' }
    }
    return { valid: true, issuedAt: entry.issuedAt }
  },
}
