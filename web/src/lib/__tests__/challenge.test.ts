import { describe, it, expect } from 'vitest'
import { buildChallenge, parseChallenge, isChallengeFresh } from '../challenge'

describe('Challenge format', () => {
  describe('buildChallenge', () => {
    it('builds challenge with correct format', () => {
      const challenge = buildChallenge({
        passId: '123',
        scope: 'text',
        nonce: 'abc123def456',
        issuedAt: 1700000000,
      })

      expect(challenge).toBe('dnr|123|text|abc123def456|1700000000')
    })

    it('handles different scope values', () => {
      const challenge = buildChallenge({
        passId: '456',
        scope: 'voice',
        nonce: 'xyz789',
        issuedAt: 1700000001,
      })

      expect(challenge).toBe('dnr|456|voice|xyz789|1700000001')
    })
  })

  describe('parseChallenge', () => {
    it('parses valid challenge', () => {
      const challenge = 'dnr|123|text|abc123def456|1700000000'
      const parsed = parseChallenge(challenge)

      expect(parsed).toEqual({
        passId: '123',
        scope: 'text',
        nonce: 'abc123def456',
        issuedAt: 1700000000,
      })
    })

    it('throws on invalid prefix', () => {
      expect(() => parseChallenge('invalid|123|text|nonce|1700000000')).toThrow('must start with dnr|')
    })

    it('throws on wrong part count', () => {
      expect(() => parseChallenge('dnr|123|text|1700000000')).toThrow('expected 5 parts, got 4')
    })

    it('throws on non-numeric passId', () => {
      expect(() => parseChallenge('dnr|abc|text|nonce|1700000000')).toThrow('passId must be numeric')
    })

    it('throws on negative issuedAt', () => {
      expect(() => parseChallenge('dnr|123|text|nonce|-100')).toThrow('issuedAt must be positive integer')
    })

    it('throws on missing scope', () => {
      expect(() => parseChallenge('dnr|123||nonce|1700000000')).toThrow('scope must be non-empty string')
    })

    it('throws on missing nonce', () => {
      expect(() => parseChallenge('dnr|123|text||1700000000')).toThrow('nonce must be non-empty string')
    })
  })

  describe('round-trip compatibility with server-side parsing', () => {
    it('produces format that decrypt.js can parse', () => {
      // Build challenge as server does
      const challenge = buildChallenge({
        passId: '42',
        scope: 'text',
        nonce: 'abc123def456789',
        issuedAt: 1700000000,
      })

      // Simulate a strict split-based parser
      const challengeParts = challenge.split('|')
      
      expect(challengeParts.length).toBe(5)
      expect(challengeParts[0]).toBe('dnr')
      expect(challengeParts[1]).toBe('42')
      expect(challengeParts[2]).toBe('text')
      expect(challengeParts[3]).toBe('abc123def456789')
      expect(parseInt(challengeParts[4], 10)).toBe(1700000000)
    })

    it('server can parse what server builds', () => {
      const original = {
        passId: '999',
        scope: 'likeness',
        nonce: 'deadbeef1234567890abcdef',
        issuedAt: 1700001234,
      }

      const challenge = buildChallenge(original)
      const parsed = parseChallenge(challenge)

      expect(parsed).toEqual(original)
    })

    it('handles large passId values', () => {
      const challenge = buildChallenge({
        passId: '999999999999999999',
        scope: 'voice',
        nonce: 'nonce123',
        issuedAt: 1700000000,
      })

      const parsed = parseChallenge(challenge)
      expect(parsed.passId).toBe('999999999999999999')
    })

    it('handles scope with special characters', () => {
      const challenge = buildChallenge({
        passId: '1',
        scope: 'text_v2',
        nonce: 'nonce',
        issuedAt: 1700000000,
      })

      // Split as a strict parser does
      const parts = challenge.split('|')
      expect(parts[2]).toBe('text_v2')
      
      // And can be parsed back
      const parsed = parseChallenge(challenge)
      expect(parsed.scope).toBe('text_v2')
    })
  })

  describe('isChallengeFresh', () => {
    it('returns true for fresh challenge', () => {
      const now = Math.floor(Date.now() / 1000)
      const challenge = {
        passId: '1',
        scope: 'text',
        nonce: 'nonce',
        issuedAt: now - 30, // 30 seconds ago
      }

      expect(isChallengeFresh(challenge)).toBe(true)
    })

    it('returns false for expired challenge', () => {
      const now = Math.floor(Date.now() / 1000)
      const challenge = {
        passId: '1',
        scope: 'text',
        nonce: 'nonce',
        issuedAt: now - 120, // 120 seconds ago (default max is 60)
      }

      expect(isChallengeFresh(challenge)).toBe(false)
    })

    it('returns false for future challenge', () => {
      const now = Math.floor(Date.now() / 1000)
      const challenge = {
        passId: '1',
        scope: 'text',
        nonce: 'nonce',
        issuedAt: now + 10, // 10 seconds in future
      }

      expect(isChallengeFresh(challenge)).toBe(false)
    })

    it('respects custom maxAge', () => {
      const now = Math.floor(Date.now() / 1000)
      const challenge = {
        passId: '1',
        scope: 'text',
        nonce: 'nonce',
        issuedAt: now - 100, // 100 seconds ago
      }

      expect(isChallengeFresh(challenge, 60)).toBe(false)
      expect(isChallengeFresh(challenge, 120)).toBe(true)
    })

    it('handles boundary condition at maxAge', () => {
      const now = Math.floor(Date.now() / 1000)
      const challenge = {
        passId: '1',
        scope: 'text',
        nonce: 'nonce',
        issuedAt: now - 60, // Exactly 60 seconds ago
      }

      // now - issuedAt = 60, which is NOT > 60, so it should be valid
      expect(isChallengeFresh(challenge, 60)).toBe(true)
      
      // But 61 seconds ago should be invalid
      challenge.issuedAt = now - 61
      expect(isChallengeFresh(challenge, 60)).toBe(false)
    })
  })
})
