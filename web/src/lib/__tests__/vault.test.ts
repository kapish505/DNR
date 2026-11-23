import { describe, it, expect } from 'vitest'
import { keccak256, toBytes } from 'viem'
import { buildVaultCondition, storedConditionsMatch } from '../vault/condition'
import { encryptBytes, decryptBytes, sha256Hex, bytesToBase64, base64ToBytes, bytesToHex } from '../vault/crypto'
import { newVaultId, VAULT_ID_PATTERN } from '../vault/kavach'
import { buildSealChallenge } from '../challenge'

const PASS = '0xEcCcECbAa16938e2576B0593fb74abBeeB58082C'
const ZERO = '0x0000000000000000000000000000000000000000'

/** What Kavach's getAccessCondition returns for a vault sealed by sealKey */
function storedFor(tokenId: string, scope: string, overrides: Record<string, unknown> = {}) {
  const c = buildVaultCondition(PASS, tokenId, scope)
  return {
    owner: ZERO,
    aggregator: '[1]',
    conditions: [{ ...c, contractAddress: c.contractAddress.toLowerCase(), ...overrides }],
  }
}

describe('vault condition', () => {
  it('is hasValidPass(:userAddress, token, keccak(scope)) == true on Sepolia', () => {
    const c = buildVaultCondition(PASS, '7', 'text')
    expect(c.chain).toBe('Sepolia')
    expect(c.method).toBe('hasValidPass')
    expect(c.parameters).toEqual([':userAddress', '7', keccak256(toBytes('text'))])
    expect(c.inputArrayType).toEqual(['address', 'uint256', 'bytes32'])
    expect(c.returnValueTest).toEqual({ comparator: '==', value: 'true' })
  })

  it('accepts exactly the rule sealKey stores', () => {
    expect(storedConditionsMatch(storedFor('7', 'text'), PASS, '7', 'text')).toBe(true)
  })

  it('rejects a vault that still has an owner who could bypass the rule', () => {
    expect(storedConditionsMatch({ ...storedFor('7', 'text'), owner: '0x1111111111111111111111111111111111111111' }, PASS, '7', 'text')).toBe(false)
  })

  it('rejects another token, scope or contract', () => {
    expect(storedConditionsMatch(storedFor('8', 'text'), PASS, '7', 'text')).toBe(false)
    expect(storedConditionsMatch(storedFor('7', 'voice'), PASS, '7', 'text')).toBe(false)
    expect(storedConditionsMatch(storedFor('7', 'text', { contractAddress: '0x2222222222222222222222222222222222222222' }), PASS, '7', 'text')).toBe(false)
  })

  it('rejects a weakened comparison or extra conditions', () => {
    expect(storedConditionsMatch(storedFor('7', 'text', { returnValueTest: { comparator: '!=', value: 'true' } }), PASS, '7', 'text')).toBe(false)
    const two = storedFor('7', 'text')
    two.conditions.push({ ...two.conditions[0], id: 2 })
    expect(storedConditionsMatch({ ...two, aggregator: '([1] or [2])' }, PASS, '7', 'text')).toBe(false)
  })

  it('rejects missing data', () => {
    expect(storedConditionsMatch(undefined, PASS, '7', 'text')).toBe(false)
    expect(storedConditionsMatch({ owner: ZERO, aggregator: '[1]', conditions: [] }, PASS, '7', 'text')).toBe(false)
  })
})

describe('vault crypto', () => {
  const key = bytesToHex(globalThis.crypto.getRandomValues(new Uint8Array(32)))

  it('round-trips with AES-256-GCM', async () => {
    const msg = new TextEncoder().encode('Summers by the lake.\nBe kind, even when it is hard.')
    const { iv, ciphertext } = await encryptBytes(key, msg)
    expect(iv.length).toBe(12)
    expect(new TextDecoder().decode(await decryptBytes(key, iv, ciphertext))).toBe(new TextDecoder().decode(msg))
  })

  it('detects tampering and the wrong key', async () => {
    const { iv, ciphertext } = await encryptBytes(key, new TextEncoder().encode('secret'))
    const tampered = new Uint8Array(ciphertext)
    tampered[0] ^= 1
    await expect(decryptBytes(key, iv, tampered)).rejects.toThrow()
    const other = bytesToHex(globalThis.crypto.getRandomValues(new Uint8Array(32)))
    await expect(decryptBytes(other, iv, ciphertext)).rejects.toThrow()
  })

  it('rejects keys that are not 32 bytes', async () => {
    await expect(encryptBytes('abcd', new Uint8Array([1]))).rejects.toThrow('32 bytes')
  })

  it('base64 and sha256 helpers are consistent', async () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255])
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes)
    expect(await sha256Hex(new TextEncoder().encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    )
  })
})

describe('vault ids and seal challenge', () => {
  it('generates Kavach-compatible random vault ids', () => {
    const a = newVaultId()
    expect(a).toMatch(VAULT_ID_PATTERN)
    expect(newVaultId()).not.toBe(a)
  })

  it('binds token, scope, vault id, ciphertext hash and time', () => {
    expect(buildSealChallenge('7', 'text', 'QmX', 'ab', 100)).toBe('dnr-seal|7|text|QmX|ab|100')
  })
})
