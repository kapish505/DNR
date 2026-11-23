import { describe, it, expect } from 'vitest'
import { nonceStore } from '../nonce-store'

// No Upstash env in tests, so this exercises the in-memory store with the same contract.
describe('nonceStore', () => {
  it('accepts a fresh nonce exactly once', async () => {
    const { nonce } = await nonceStore.generate('7', 'text')
    expect((await nonceStore.verify(nonce, '7', 'text')).valid).toBe(true)
    const replay = await nonceStore.verify(nonce, '7', 'text')
    expect(replay.valid).toBe(false)
    expect(replay.reason).toBe('nonce_not_found_or_used')
  })

  it('is bound to its pass and scope, and is consumed by a mismatched attempt', async () => {
    const a = await nonceStore.generate('7', 'text')
    expect((await nonceStore.verify(a.nonce, '8', 'text')).reason).toBe('passId_mismatch')
    expect((await nonceStore.verify(a.nonce, '7', 'text')).valid).toBe(false)

    const b = await nonceStore.generate('7', 'text')
    expect((await nonceStore.verify(b.nonce, '7', 'voice')).reason).toBe('scope_mismatch')
  })

  it('rejects unknown nonces', async () => {
    expect((await nonceStore.verify('ab'.repeat(32), '7', 'text')).valid).toBe(false)
  })

  it('issues distinct 64-hex nonces', async () => {
    const a = await nonceStore.generate('1', 'text')
    const b = await nonceStore.generate('1', 'text')
    expect(a.nonce).toMatch(/^[0-9a-f]{64}$/)
    expect(a.nonce).not.toBe(b.nonce)
  })
})
