import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { Noir } from '@noir-lang/noir_js'
import {
  ALL_SCOPES,
  SNARK_FIELD,
  commitRules,
  recoverRules,
  requestFits,
  saltFrom,
  scopeMask,
  scopesFromMask,
  type PassRequest,
  type PrivateRules,
} from '@/lib/privateRules'
import { buildRulesCondition, storedRulesConditionMatch } from '@/lib/vault/condition'

const circuit = JSON.parse(readFileSync(join(__dirname, '../../../public/zk/private_rules.json'), 'utf8'))

const allRules: PrivateRules[] = []
for (let mask = 1; mask < 8; mask++)
  for (const audience of [0, 1, 2] as const) for (const purpose of [0, 1] as const) allRules.push({ scopes: scopesFromMask(mask), audience, purpose })
const allRequests: PassRequest[] = []
for (let mask = 1; mask < 8; mask++)
  for (const audience of [0, 1] as const) for (const purpose of [0, 1] as const) allRequests.push({ scopes: scopesFromMask(mask), audience, purpose })

describe('private rules (spec 11)', () => {
  it('commits exactly as the Noir circuit does', () => {
    // circuits/private_rules print_demo_commitment: commit(7, 1, 1, 12345)
    expect(commitRules({ scopes: ['text', 'voice', 'likeness'], audience: 1, purpose: 1 }, 12345n)).toBe(
      '0x21f4938329e411695ef6686ce472185b69ad09dd6b306d4eb49c7385e90a87e9'
    )
  })

  it('maps scopes to the circuit bitmask', () => {
    expect(scopeMask(['text'])).toBe(1)
    expect(scopeMask(['likeness', 'voice'])).toBe(6)
    expect(scopesFromMask(5)).toEqual(['text', 'likeness'])
    expect(() => scopeMask(['smell'])).toThrow()
    expect(ALL_SCOPES).toEqual(['text', 'voice', 'likeness'])
  })

  it('derives a field-element salt that depends on the signature and the expiry', () => {
    const sig = ('0x' + 'ab'.repeat(65)) as `0x${string}`
    const a = saltFrom(sig, 100n)
    expect(a).toBeLessThan(SNARK_FIELD)
    expect(saltFrom(sig, 100n)).toBe(a)
    expect(saltFrom(sig, 101n)).not.toBe(a)
  })

  it('lets the owner recover every rule set from the commitment and salt alone', () => {
    for (const rules of allRules) expect(recoverRules(commitRules(rules, 777n), 777n)).toEqual(rules)
    expect(recoverRules(commitRules(allRules[0], 777n), 778n)).toBeNull()
  })

  // P1: the circuit accepts a request exactly when requestFits says it fits (every combination)
  it('P1: no request outside the rules yields a witness, every request inside does', async () => {
    const noir = new Noir(circuit)
    const salt = 424242n
    let fits = 0
    for (const rules of allRules) {
      const commitment = commitRules(rules, salt)
      for (const req of allRequests) {
        const inputs = {
          scopes: scopeMask(rules.scopes), audience: rules.audience, purpose: rules.purpose, salt: salt.toString(), commitment,
          req_scopes: scopeMask(req.scopes), req_audience: req.audience, req_purpose: req.purpose,
        }
        const ok = await noir.execute(inputs).then(() => true, () => false)
        expect(ok, JSON.stringify({ rules, req })).toBe(requestFits(rules, req) === null)
        if (ok) fits++
      }
    }
    expect(fits).toBeGreaterThan(0)
    expect(fits).toBeLessThan(allRules.length * allRequests.length)
  }, 120_000)

  it('a prover cannot use rules other than the committed ones', async () => {
    const noir = new Noir(circuit)
    const commitment = commitRules({ scopes: ['text'], audience: 0, purpose: 0 }, 9n)
    const lie = { scopes: 7, audience: 1, purpose: 1, salt: '9', commitment, req_scopes: 7, req_audience: 1, req_purpose: 1 }
    await expect(noir.execute(lie)).rejects.toThrow()
  })

  it('accepts only the exact canReadRules vault condition, with no owner', () => {
    const ct = '0x1e69794e742D031a1536c7d037bd303aA28DD510'
    const good: any = { owner: '0x0000000000000000000000000000000000000000', aggregator: '([1])', conditions: [buildRulesCondition(ct, '4')] }
    expect(storedRulesConditionMatch(good, ct, '4')).toBe(true)
    expect(storedRulesConditionMatch(good, ct, '5')).toBe(false)
    expect(storedRulesConditionMatch({ ...good, owner: '0x0000000000000000000000000000000000000001' }, ct, '4')).toBe(false)
    expect(storedRulesConditionMatch({ ...good, conditions: [{ ...buildRulesCondition(ct, '4'), method: 'isHeir' } as any] }, ct, '4')).toBe(false)
    expect(storedRulesConditionMatch({ ...good, conditions: [buildRulesCondition(ct, '4'), buildRulesCondition(ct, '4')] as any[] }, ct, '4')).toBe(false)
  })
})
