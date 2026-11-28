/**
 * Phase 2 feature flags. Every add-on sits behind one of these, and the core demo
 * must pass with all of them on and all of them off (tests/core-flow.spec.ts,
 * run by `bun run test:e2e:flags`).
 *
 * Set NEXT_PUBLIC_FEATURES to "all", "none" (default), or a comma list such as
 * "gasless,deathProof". Inlined at build time, so it is the same on server and client.
 */

export const FEATURE_NAMES = [
  'gasless', // spec 6: sponsored gas through an ERC-4337 smart wallet
  'deathProof', // spec 8: claim, registrar attestation (EAS), challenge window
  'estateWallet', // spec 9: ERC-6551 estate account, fees, heir shares
  'ownVoice', // spec 10: the owner's own cloned voice, created only at summon time
  'privateRules', // spec 11: rules kept as a commitment, proved in zero knowledge
  'ipfsStorage', // spec 12: ciphertext pinned to IPFS, Supabase as cache
  'provenance', // spec 13: C2PA manifests on audio replies
  'rslInterop', // spec 14: RSL-MEDIA export and import
  'pqConsent', // spec 15: ML-DSA signature over the consent document
  'pwa', // spec 16: installable web app
] as const

export type Feature = (typeof FEATURE_NAMES)[number]

export function parseFeatures(value: string | undefined): Record<Feature, boolean> {
  const raw = (value ?? '').trim()
  const on = new Set(
    raw === 'all' ? FEATURE_NAMES : raw === '' || raw === 'none' ? [] : raw.split(',').map((s) => s.trim())
  )
  for (const name of on) {
    if (!(FEATURE_NAMES as readonly string[]).includes(name)) throw new Error(`Unknown feature flag "${name}"`)
  }
  return Object.fromEntries(FEATURE_NAMES.map((f) => [f, on.has(f)])) as Record<Feature, boolean>
}

export const features = parseFeatures(process.env.NEXT_PUBLIC_FEATURES)

export const isOn = (feature: Feature) => features[feature]
