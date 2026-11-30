import { describe, it, expect } from 'vitest'
import { privateKeyToAccount } from 'viem/accounts'
import {
  PQ_KEY_MESSAGE,
  bundleHash,
  canonicalJson,
  documentFromChain,
  keysFromWalletSignature,
  signDocument,
  verifyBundle,
  isBundle,
} from '../pq'

const owner = privateKeyToAccount('0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d')
const chainDoc = () =>
  documentFromChain({
    chainId: 11155111,
    consentToken: '0xE0F52AFeE2A275c5aB74381C11ae14322047BB05',
    tokenId: 4n,
    scopes: ['text', 'voice'],
    audience: 1,
    purpose: 0,
    expiry: 1_900_000_000n,
    heirs: ['0x4C745b82874dADc3B6e00Cff85139439E0dC492A', '0x232C2FBC2E7311765BCC252E8d009d75bC2Ca8D5'],
    heirThreshold: 2n,
    heartbeatInterval: 60n,
    registrars: [],
    challengeWindow: 0n,
  })

async function signed() {
  const keys = keysFromWalletSignature(await owner.signMessage({ message: PQ_KEY_MESSAGE }))
  return signDocument(chainDoc(), keys)
}

describe('post-quantum consent (spec 15)', () => {
  it('P3: the same wallet always derives the same ML-DSA key', async () => {
    const a = keysFromWalletSignature(await owner.signMessage({ message: PQ_KEY_MESSAGE }))
    const b = keysFromWalletSignature(await owner.signMessage({ message: PQ_KEY_MESSAGE }))
    expect(Buffer.from(a.publicKey).equals(Buffer.from(b.publicKey))).toBe(true)
  })

  it('P1: a signed, anchored, unchanged record verifies', async () => {
    const bundle = await signed()
    const v = verifyBundle(bundle, { expectedHash: bundleHash(bundle), onchain: chainDoc() })
    expect(v).toEqual({ signatureValid: true, hashMatches: true, matchesChain: true, reasons: [] })
    expect(isBundle(JSON.parse(JSON.stringify(bundle)))).toBe(true)
  })

  it('P2: flipping any byte of the signature, key or document breaks it', async () => {
    const bundle = await signed()
    const flip = (hex: string, at: number) => {
      const i = 2 + at * 2
      const byte = (parseInt(hex.slice(i, i + 2), 16) ^ 1).toString(16).padStart(2, '0')
      return (hex.slice(0, i) + byte + hex.slice(i + 2)) as `0x${string}`
    }
    for (const at of [0, 100, 1000]) {
      expect(verifyBundle({ ...bundle, signature: flip(bundle.signature, at) }).signatureValid).toBe(false)
      expect(verifyBundle({ ...bundle, publicKey: flip(bundle.publicKey, at) }).signatureValid).toBe(false)
    }
    expect(verifyBundle({ ...bundle, document: { ...bundle.document, purpose: 1 } }).signatureValid).toBe(false)
  })

  it('reports rules that changed after signing, and the wrong anchored hash', async () => {
    const bundle = await signed()
    const changed = { ...chainDoc(), scopes: ['text'] }
    const v = verifyBundle(bundle, { expectedHash: ('0x' + '00'.repeat(32)) as `0x${string}`, onchain: changed })
    expect(v.signatureValid).toBe(true)
    expect(v.hashMatches).toBe(false)
    expect(v.matchesChain).toBe(false)
    expect(v.reasons.join(' ')).toMatch(/changed after they were signed/)
  })

  it('canonical JSON ignores key order', () => {
    expect(canonicalJson({ b: 1, a: { d: [1, 2], c: 'x' } })).toBe(canonicalJson({ a: { c: 'x', d: [1, 2] }, b: 1 }))
  })
})
