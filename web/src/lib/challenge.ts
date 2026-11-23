/**
 * Challenge format for DNR vault access
 * 
 * Format: dnr|{passId}|{scope}|{nonce}|{issuedAt}
 * Using | separator to avoid ambiguity with - in base64 or hex strings
 * 
 * Example: dnr|123|text|abc123|1700000000
 */

export interface Challenge {
  passId: string
  scope: string
  nonce: string
  issuedAt: number
}

/**
 * Build challenge string from components
 */
export function buildChallenge(params: Challenge): string {
  const { passId, scope, nonce, issuedAt } = params
  return `dnr|${passId}|${scope}|${nonce}|${issuedAt}`
}

/**
 * Parse challenge string into components
 * @throws Error if challenge format is invalid
 */
export function parseChallenge(challenge: string): Challenge {
  if (!challenge || !challenge.startsWith('dnr|')) {
    throw new Error('Invalid challenge: must start with dnr|')
  }

  const parts = challenge.split('|')
  if (parts.length !== 5) {
    throw new Error(`Invalid challenge: expected 5 parts, got ${parts.length}`)
  }

  const [prefix, passId, scope, nonce, issuedAtStr] = parts

  if (prefix !== 'dnr') {
    throw new Error('Invalid challenge: invalid prefix')
  }

  if (!/^\d+$/.test(passId)) {
    throw new Error('Invalid challenge: passId must be numeric')
  }

  if (!scope || typeof scope !== 'string') {
    throw new Error('Invalid challenge: scope must be non-empty string')
  }

  if (!nonce || typeof nonce !== 'string') {
    throw new Error('Invalid challenge: nonce must be non-empty string')
  }

  const issuedAt = parseInt(issuedAtStr, 10)
  if (isNaN(issuedAt) || issuedAt < 0) {
    throw new Error('Invalid challenge: issuedAt must be positive integer')
  }

  return {
    passId,
    scope,
    nonce,
    issuedAt,
  }
}

/**
 * Validate challenge freshness
 * @param challenge Parsed challenge
 * @param maxAgeSeconds Maximum age in seconds (default: 60)
 * @returns true if challenge is fresh and not from future
 */
export function isChallengeFresh(challenge: Challenge, maxAgeSeconds = 60): boolean {
  const now = Math.floor(Date.now() / 1000)
  
  // Check not from future
  if (challenge.issuedAt > now) {
    return false
  }
  
  // Check not too old
  if (now - challenge.issuedAt > maxAgeSeconds) {
    return false
  }
  
  return true
}

/**
 * Seal challenge signed by the consent token owner when sealing memories.
 * Binds the token, scope, Kavach vault id and the exact ciphertext, plus a timestamp.
 * Format: dnr-seal|{tokenId}|{scope}|{vaultId}|{sha256 hex of ciphertext}|{issuedAt}
 */
export function buildSealChallenge(
  tokenId: string,
  scope: string,
  vaultId: string,
  ciphertextSha256: string,
  issuedAt: number
): string {
  return `dnr-seal|${tokenId}|${scope}|${vaultId}|${ciphertextSha256}|${issuedAt}`
}
