import { createHmac, randomBytes } from 'crypto'

/**
 * Session token format: {passId}|{grantee}|{exp}|{signature}
 * 
 * - passId: summoning pass ID
 * - grantee: grantee address (lowercase)
 * - exp: expiry timestamp (Unix seconds)
 * - signature: HMAC-SHA256 of passId|grantee|exp
 */

const TOKEN_TTL_SECONDS = 3600 // 1 hour
// Shared across route bundles in one process, so a session issued by the seance
// route also verifies in the Polly route when no secret is configured.
const globalForSessions = globalThis as unknown as { __dnrSessionSecret?: string }
const SECRET =
  process.env.SEANCE_SESSION_SECRET ||
  (globalForSessions.__dnrSessionSecret ??= (() => {
    console.warn('SEANCE_SESSION_SECRET not set, using an ephemeral secret (sessions end on restart)')
    return randomBytes(32).toString('hex')
  })())

interface SessionPayload {
  passId: string
  grantee: string
  exp: number
}

/**
 * Issue a signed session token after successful init.
 */
export function issueSessionToken(passId: string, grantee: string): string {
  const exp = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS
  const payload = `${passId}|${grantee.toLowerCase()}|${exp}`
  const signature = createHmac('sha256', SECRET).update(payload).digest('hex')
  return `${payload}|${signature}`
}

/**
 * Verify and parse a session token.
 * Returns null if invalid or expired.
 */
export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('|')
  if (parts.length !== 4) {
    return null
  }

  const [passId, grantee, expStr, signature] = parts
  const exp = parseInt(expStr, 10)

  if (isNaN(exp)) {
    return null
  }

  // Check expiry
  const now = Math.floor(Date.now() / 1000)
  if (now >= exp) {
    return null
  }

  // Verify signature
  const payload = `${passId}|${grantee}|${exp}`
  const expectedSignature = createHmac('sha256', SECRET).update(payload).digest('hex')

  if (signature !== expectedSignature) {
    return null
  }

  return { passId, grantee, exp }
}
