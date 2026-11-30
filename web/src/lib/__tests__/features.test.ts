import { describe, it, expect } from 'vitest'
import { parseFeatures, FEATURE_NAMES } from '@config/features'

describe('feature flags', () => {
  it('are all off by default', () => {
    expect(Object.values(parseFeatures(undefined)).every((v) => !v)).toBe(true)
    expect(Object.values(parseFeatures('none')).every((v) => !v)).toBe(true)
  })
  it('"all" turns every flag on', () => {
    expect(Object.values(parseFeatures('all')).filter(Boolean)).toHaveLength(FEATURE_NAMES.length)
  })
  it('accepts a comma list and rejects unknown names', () => {
    const f = parseFeatures('gasless, pwa')
    expect(f.gasless && f.pwa && !f.deathProof).toBe(true)
    expect(() => parseFeatures('gasless,teleport')).toThrow(/teleport/)
  })
})
