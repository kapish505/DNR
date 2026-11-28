import type { Address } from 'viem'

/**
 * Spec 6 (gasless), R2: only DNR's own actions are sponsored. Privy's native sponsorship has
 * no contract allowlist, so this is enforced in the app before any sponsored send
 * (design.md records the gap: no server-side enforcement yet).
 *
 * Calls to shared contracts (the ERC-6551 registry, EAS) are sponsored only when their
 * arguments make them DNR actions: creating a DNR estate, or attesting a death under DNR's schema.
 */

export interface SponsorRule {
  address?: string
  functions: readonly string[]
  /** Extra check on the call's arguments */
  check?: (args: readonly unknown[]) => boolean
}

export interface SponsorConfig {
  consentToken?: string
  summoningPass?: string
  erc6551Registry?: string
  estateImplementation?: string
  eas?: string
  deathSchema?: string
  pqSchema?: string
  /** Spec 12: DnrRegistry (vault index CIDs) */
  dnrRegistry?: string
  /** Estate accounts the caller is acting on (computed per token) */
  estates?: readonly string[]
}

export const SPONSORED_FUNCTIONS = {
  consentToken: ['mint', 'mintWithDeathProof', 'mintPrivate', 'updatePrivateRules', 'heartbeat', 'attestDeath', 'submitDeathProof', 'finalizeDeath'],
  summoningPass: ['proposePass', 'proposePassWithProof', 'approvePass', 'revokePass', 'payPassFee', 'refundPassFee'],
  estate: ['setShares', 'setMinimumFee', 'withdraw'],
  dnrRegistry: ['setVaultIndex'],
} as const

const same = (a?: unknown, b?: string) => typeof a === 'string' && !!b && a.toLowerCase() === b.toLowerCase()

export function sponsorRules(cfg: SponsorConfig): SponsorRule[] {
  return [
    { address: cfg.consentToken, functions: SPONSORED_FUNCTIONS.consentToken },
    { address: cfg.summoningPass, functions: SPONSORED_FUNCTIONS.summoningPass },
    { address: cfg.dnrRegistry, functions: SPONSORED_FUNCTIONS.dnrRegistry },
    ...(cfg.estates ?? []).map((address) => ({ address, functions: SPONSORED_FUNCTIONS.estate })),
    {
      // Only creating a DNR estate: DNR's implementation, bound to the ConsentToken
      address: cfg.erc6551Registry,
      functions: ['createAccount'],
      check: (args) => same(args[0], cfg.estateImplementation) && same(args[3], cfg.consentToken),
    },
    {
      // Only DNR attestations: a death (spec 8) or an owner's post-quantum consent anchor (spec 15)
      address: cfg.eas,
      functions: ['attest'],
      check: (args) => {
        const schema = (args[0] as { schema?: unknown } | undefined)?.schema
        return same(schema, cfg.deathSchema) || same(schema, cfg.pqSchema)
      },
    },
  ]
}

export function sponsorable(
  call: { address: string; functionName: string; args?: readonly unknown[] },
  rules: SponsorRule[]
): { ok: true } | { ok: false; reason: string } {
  const forAddress = rules.filter((r) => r.address && same(call.address, r.address))
  if (forAddress.length === 0) return { ok: false, reason: 'Only DNR contracts are sponsored' }
  const rule = forAddress.find((r) => r.functions.includes(call.functionName))
  if (!rule) return { ok: false, reason: `"${call.functionName}" is not a sponsored action` }
  if (rule.check && !rule.check(call.args ?? [])) return { ok: false, reason: `This "${call.functionName}" is not a DNR action` }
  return { ok: true }
}

export const dnrSponsorConfig = (estates: readonly string[] = []): SponsorConfig => ({
  consentToken: process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as Address | undefined,
  summoningPass: process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address | undefined,
  erc6551Registry: process.env.NEXT_PUBLIC_ERC6551_REGISTRY,
  estateImplementation: process.env.NEXT_PUBLIC_ESTATE_IMPLEMENTATION,
  eas: process.env.NEXT_PUBLIC_EAS_ADDRESS,
  deathSchema: process.env.NEXT_PUBLIC_DEATH_SCHEMA,
  pqSchema: process.env.NEXT_PUBLIC_PQ_SCHEMA,
  dnrRegistry: process.env.NEXT_PUBLIC_DNR_REGISTRY,
  estates,
})
