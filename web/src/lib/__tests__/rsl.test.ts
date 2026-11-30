import { describe, it, expect } from 'vitest'
import { toRsl, fromRsl, parseXml, RSL_NS, RslError, type DnrRules, type Audience, type Purpose } from '../rsl'

const url = 'https://dnr.example/consent/7'

describe('RSL export', () => {
  it('writes only RSL 1.0 core elements in the RSL namespace', () => {
    const xml = toRsl({ scopes: ['text', 'voice'], audience: 'ANYONE', purpose: 'PRIVATE', tokenId: '7', heirThreshold: 2, heirCount: 3 }, url)
    const root = parseXml(xml)
    expect(root.name).toBe('rsl')
    expect(root.attrs.xmlns).toBe(RSL_NS)

    // Every unprefixed element must be one RSL 1.0 defines
    const allowed = new Set(['rsl', 'content', 'license', 'permits', 'prohibits', 'payment', 'standard', 'custom', 'amount', 'accepts', 'reporting', 'legal', 'alternate', 'schema', 'copyright', 'terms'])
    const walk = (n: ReturnType<typeof parseXml>): void => {
      if (!n.name.includes(':')) expect(allowed.has(n.name), `<${n.name}> is not RSL 1.0`).toBe(true)
      n.children.forEach(walk)
    }
    walk(root)

    // Usage and user tokens come only from the RSL vocabularies
    const usage = new Set(['all', 'ai-all', 'ai-train', 'ai-input', 'ai-index', 'search'])
    const user = new Set(['commercial', 'non-commercial', 'education', 'government', 'personal'])
    const license = root.children[0].children[0]
    for (const c of license.children) {
      const vocab = c.attrs.type === 'usage' ? usage : user
      for (const t of c.text.split(/\s+/)) expect(vocab.has(t), `${t} not in RSL ${c.attrs.type} vocabulary`).toBe(true)
    }
  })

  it('Do Not Resurrect prohibits all use', () => {
    const xml = toRsl({ scopes: ['text'], audience: 'DO_NOT_RESURRECT', purpose: 'PRIVATE' }, url)
    expect(xml).toContain('<prohibits type="usage">all</prohibits>')
    expect(xml).not.toContain('<permits')
  })

  it('never permits training', () => {
    for (const audience of ['ANYONE', 'FAMILY_ONLY'] as Audience[])
      for (const purpose of ['PRIVATE', 'COMMERCIAL'] as Purpose[]) {
        const xml = toRsl({ scopes: ['text'], audience, purpose }, url)
        expect(xml).toMatch(/<prohibits type="usage">[^<]*ai-train/)
      }
  })

  it('escapes the content URL', () => {
    expect(toRsl({ scopes: ['text'], audience: 'ANYONE', purpose: 'PRIVATE' }, 'https://x/?a=1&b="2"')).toContain('url="https://x/?a=1&amp;b=&quot;2&quot;"')
  })
})

describe('RSL import', () => {
  it('round-trips every combination through the DNR extension', () => {
    const scopesets = [['text'], ['voice'], ['text', 'voice', 'likeness']]
    for (const scopes of scopesets)
      for (const audience of ['ANYONE', 'FAMILY_ONLY', 'DO_NOT_RESURRECT'] as Audience[])
        for (const purpose of ['PRIVATE', 'COMMERCIAL'] as Purpose[]) {
          const rules: DnrRules = { scopes, audience, purpose, expiry: 1_900_000_000 }
          expect(fromRsl(toRsl(rules, url)).rules).toEqual(rules)
        }
  })

  it('reads plain RSL from the spec example and says what it could not map', () => {
    const plain = `<rsl xmlns="${RSL_NS}"><content url="/"><license><permits type="usage">search</permits><payment type="attribution"/></license></content></rsl>`
    const res = fromRsl(plain)
    expect(res.source).toBe('rsl-core')
    expect(res.rules.audience).toBe('DO_NOT_RESURRECT') // search only: no AI input allowed
    expect(res.warnings.join(' ')).toMatch(/Payment/)
  })

  it('plain RSL allowing ai-input becomes family only, private, text', () => {
    const plain = `<rsl xmlns="${RSL_NS}"><content url="/"><license><permits type="usage">ai-input</permits><permits type="user">personal</permits></license></content></rsl>`
    expect(fromRsl(plain).rules).toEqual({ scopes: ['text'], audience: 'FAMILY_ONLY', purpose: 'PRIVATE' })
  })

  it('rejects documents that are not RSL 1.0', () => {
    expect(() => fromRsl('<rsl><content url="/"/></rsl>')).toThrow(RslError)
    expect(() => fromRsl('<foo xmlns="https://rslstandard.org/rsl"/>')).toThrow(RslError)
    expect(() => fromRsl('<!DOCTYPE x [<!ENTITY e "x">]><rsl/>')).toThrow(/DTD/)
    expect(() => fromRsl(`<rsl xmlns="${RSL_NS}"><content url="/">`)).toThrow(RslError)
  })
})
