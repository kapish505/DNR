import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from 'vitest'
import { parseChallenge, isChallengeFresh } from '@/lib/challenge'

/**
 * Vault API unit tests
 * 
 * Tests challenge parsing, validation, and basic API contract without requiring
 * full blockchain integration or storage dependencies.
 */

describe('VaultGate Challenge Format', () => {
  it('should parse challenge with pipe separator', () => {
    const challenge = 'dnr|123|text|abc123|1700000000'
    const parsed = parseChallenge(challenge)
    
    expect(parsed).toEqual({
      passId: '123',
      scope: 'text',
      nonce: 'abc123',
      issuedAt: 1700000000,
    })
  })

  it('should reject challenge with wrong prefix', () => {
    const challenge = 'wrong|123|text|abc123|1700000000'
    expect(() => parseChallenge(challenge)).toThrow('must start with dnr|')
  })

  it('should reject challenge with wrong part count', () => {
    const challenge = 'dnr|123|text|abc123' // missing issuedAt
    expect(() => parseChallenge(challenge)).toThrow('expected 5 parts')
  })

  it('should reject challenge with non-numeric issuedAt', () => {
    const challenge = 'dnr|123|text|abc123|notanumber'
    expect(() => parseChallenge(challenge)).toThrow('must be positive integer')
  })
})

describe('VaultGate Challenge Freshness', () => {
  it('should accept fresh challenge (within 60 seconds)', () => {
    const now = Math.floor(Date.now() / 1000)
    const challenge = parseChallenge(`dnr|1|text|nonce|${now - 30}`) // 30 seconds ago
    expect(isChallengeFresh(challenge)).toBe(true)
  })

  it('should reject stale challenge (older than 60 seconds)', () => {
    const now = Math.floor(Date.now() / 1000)
    const challenge = parseChallenge(`dnr|1|text|nonce|${now - 120}`) // 2 minutes ago
    expect(isChallengeFresh(challenge)).toBe(false)
  })

  it('should reject challenge from future', () => {
    const now = Math.floor(Date.now() / 1000)
    const challenge = parseChallenge(`dnr|1|text|nonce|${now + 30}`) // 30 seconds in future
    expect(isChallengeFresh(challenge)).toBe(false)
  })

  it('should accept challenge at exact 60-second boundary', () => {
    const now = Math.floor(Date.now() / 1000)
    const challenge1 = parseChallenge(`dnr|1|text|nonce|${now - 60}`)
    const challenge2 = parseChallenge(`dnr|1|text|nonce|${now}`)
    
    expect(isChallengeFresh(challenge1)).toBe(true)
    expect(isChallengeFresh(challenge2)).toBe(true)
  })

  it('should reject challenge just past 60-second boundary', () => {
    const now = Math.floor(Date.now() / 1000)
    const challenge = parseChallenge(`dnr|1|text|nonce|${now - 61}`)
    expect(isChallengeFresh(challenge)).toBe(false)
  })
})

describe('VaultGate API Contract Validation', () => {
  it('should validate nonce route response shape', async () => {
    // Mock response shape that /api/vault/nonce should return
    const mockNonceResponse = {
      challenge: 'dnr|123|text|abc123def456|1700000000',
      nonce: 'abc123def456',
      passId: '123',
      scope: 'text',
    }

    // Verify it contains required fields
    expect(mockNonceResponse).toHaveProperty('challenge')
    expect(mockNonceResponse).toHaveProperty('nonce')
    expect(mockNonceResponse.challenge).toMatch(/^dnr\|/)
    
    // Verify challenge is parseable
    const parsed = parseChallenge(mockNonceResponse.challenge)
    expect(parsed.passId).toBe('123')
    expect(parsed.scope).toBe('text')
    expect(parsed.nonce).toBe('abc123def456')
  })

  it('should validate dataKey route request shape', () => {
    const mockDataKeyRequest = {
      challenge: 'dnr|123|text|abc123|1700000000',
      signature: '0x1234567890abcdef',
    }

    // Verify required fields
    expect(mockDataKeyRequest).toHaveProperty('challenge')
    expect(mockDataKeyRequest).toHaveProperty('signature')
    expect(mockDataKeyRequest.signature).toMatch(/^0x[a-fA-F0-9]+$/)
  })

  it('should validate encrypt route request shape', () => {
    const mockEncryptRequest = {
      tokenId: '1',
      scope: 'text',
      file: {
        name: 'memory.txt',
        content: 'base64-encoded-content',
        mimeType: 'text/plain',
      },
      signature: '0x1234567890abcdef',
      timestamp: Math.floor(Date.now() / 1000),
    }

    // Verify required fields
    expect(mockEncryptRequest).toHaveProperty('tokenId')
    expect(mockEncryptRequest).toHaveProperty('scope')
    expect(mockEncryptRequest).toHaveProperty('file')
    expect(mockEncryptRequest.file).toHaveProperty('name')
    expect(mockEncryptRequest.file).toHaveProperty('content')
    expect(mockEncryptRequest).toHaveProperty('signature')
    expect(mockEncryptRequest).toHaveProperty('timestamp')
  })
})

describe('Challenge parsing compatibility', () => {
  it('should round-trip challenge through decrypt.js parser', () => {
    // Simulate what decrypt.js does
    const challenge = 'dnr|456|voice|xyz789|1700001234'
    
    // decrypt.js parsing logic:
    const parts = challenge.split('|')
    expect(parts.length).toBe(5)
    
    const [prefix, passId, scope, nonce, issuedAtStr] = parts
    expect(prefix).toBe('dnr')
    expect(passId).toBe('456')
    expect(scope).toBe('voice')
    expect(nonce).toBe('xyz789')
    expect(parseInt(issuedAtStr, 10)).toBe(1700001234)
    
    // Our library should produce same result
    const parsed = parseChallenge(challenge)
    expect(parsed.passId).toBe(passId)
    expect(parsed.scope).toBe(scope)
    expect(parsed.nonce).toBe(nonce)
    expect(parsed.issuedAt).toBe(parseInt(issuedAtStr, 10))
  })

  it('should handle all valid scopes', () => {
    const scopes = ['text', 'voice', 'likeness']
    
    scopes.forEach(scope => {
      const challenge = `dnr|1|${scope}|nonce123|1700000000`
      const parsed = parseChallenge(challenge)
      expect(parsed.scope).toBe(scope)
    })
  })
})
