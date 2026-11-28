import { concat, keccak256, toHex, type Hex } from 'viem'
import { poseidon4 } from 'poseidon-lite'

/**
 * Spec 11: private consent rules. The chain stores only
 *   commitment = Poseidon(scopes bitmask, audience, purpose, salt)
 * (circuits/private_rules). Pure helpers, shared by the browser, the API and tests.
 */

export type RuleScope = 'text' | 'voice' | 'likeness'
export const SCOPE_BITS: Record<RuleScope, number> = { text: 1, voice: 2, likeness: 4 }
export const ALL_SCOPES = Object.keys(SCOPE_BITS) as RuleScope[]

/** audience 0 FAMILY_ONLY, 1 ANYONE, 2 DO_NOT_RESURRECT; purpose 0 PRIVATE, 1 COMMERCIAL */
export interface PrivateRules {
  scopes: RuleScope[]
  audience: 0 | 1 | 2
  purpose: 0 | 1
}

export interface PassRequest {
  scopes: RuleScope[]
  audience: 0 | 1
  purpose: 0 | 1
}

/** BN254 scalar field: the salt and the commitment are field elements */
export const SNARK_FIELD = 21888242871839275222246405745257275088548364400416034343698204186575808495617n

/** What the owner signs to derive the salt. The same wallet always gets the same salt, so the owner can always recover their rules. */
export const SALT_MESSAGE =
  'Do Not Resurrect: private rules\n\nSigning this derives the secret that hides your consent rules on chain. It costs nothing and moves no funds.'

export function scopeMask(scopes: readonly string[]): number {
  let mask = 0
  for (const s of scopes) {
    const bit = SCOPE_BITS[s as RuleScope]
    if (!bit) throw new Error(`Unknown scope "${s}"`)
    mask |= bit
  }
  return mask
}

export function scopesFromMask(mask: number): RuleScope[] {
  return ALL_SCOPES.filter((s) => mask & SCOPE_BITS[s])
}

/** Salt from the owner's signature and the rules' expiry (so a changed expiry gives a new commitment) */
export function saltFrom(signature: Hex, expiry: bigint): bigint {
  return BigInt(keccak256(concat([signature, toHex(expiry, { size: 32 })]))) % SNARK_FIELD
}

export function commitRules(rules: PrivateRules, salt: bigint): Hex {
  const c = poseidon4([BigInt(scopeMask(rules.scopes)), BigInt(rules.audience), BigInt(rules.purpose), salt])
  return toHex(c, { size: 32 })
}

/** The owner's recovery path: only 48 rule sets exist, so the salt alone finds the rules */
export function recoverRules(commitment: Hex, salt: bigint): PrivateRules | null {
  for (let mask = 1; mask < 8; mask++)
    for (const audience of [0, 1, 2] as const)
      for (const purpose of [0, 1] as const) {
        const rules = { scopes: scopesFromMask(mask), audience, purpose }
        if (commitRules(rules, salt).toLowerCase() === commitment.toLowerCase()) return rules
      }
  return null
}

/** Mirrors the circuit's checks, so the UI can say why a request cannot be proven before trying */
export function requestFits(rules: PrivateRules, req: PassRequest): string | null {
  if (rules.audience === 2) return 'This person said Do Not Resurrect.'
  if (req.scopes.length === 0) return 'Choose at least one scope.'
  if ((scopeMask(req.scopes) & scopeMask(rules.scopes)) !== scopeMask(req.scopes)) return 'A requested scope is outside their consent.'
  if (req.audience > rules.audience) return 'They allowed family only.'
  if (req.purpose > rules.purpose) return 'They did not allow commercial use.'
  return null
}

/** The sealed record heirs open: everything needed to prove a request */
export interface SealedRules extends PrivateRules {
  version: 1
  tokenId: string
  salt: string
}

export function buildRulesChallenge(tokenId: string, vaultId: string, sha256: string, issuedAt: number) {
  return `dnr-rules|${tokenId}|${vaultId}|${sha256}|${issuedAt}`
}
