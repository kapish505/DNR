/**
 * Spec 14: DNR rules <-> RSL 1.0 (Really Simple Licensing, rslstandard.org/rsl, RSL-SPEC-1.0,
 * Recommendation 2025-12-10).
 *
 * Only RSL 1.0 core elements and vocabulary are written in the RSL namespace. Everything DNR
 * has that RSL does not (scopes, family-only audience, consent expiry, heirs and quorum,
 * the death trigger, passes) goes in DNR's own namespace, which RSL Core consumers ignore
 * (spec section 1.2). "RSL-MEDIA" is not published, so nothing here claims to follow it.
 * Mapping table and reasoning: docs/rsl-mapping.md.
 */

export const RSL_NS = 'https://rslstandard.org/rsl'
export const DNR_NS = 'https://github.com/kapish505/DNR/ns/rsl-ext/1'

export type Audience = 'FAMILY_ONLY' | 'ANYONE' | 'DO_NOT_RESURRECT'
export type Purpose = 'PRIVATE' | 'COMMERCIAL'

export interface DnrRules {
  scopes: string[] // text, voice, likeness
  audience: Audience
  purpose: Purpose
  expiry?: number // unix seconds: no new passes after this
  // Read-only context for export (never imported as authority)
  tokenId?: string
  heirThreshold?: number
  heirCount?: number
  deathProof?: boolean
}

const AUDIENCES: Audience[] = ['FAMILY_ONLY', 'ANYONE', 'DO_NOT_RESURRECT']
const PURPOSES: Purpose[] = ['PRIVATE', 'COMMERCIAL']

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** DNR rules -> RSL 1.0 XML. `contentUrl` is the public URL of the consent record. */
export function toRsl(rules: DnrRules, contentUrl: string): string {
  const lines: string[] = []
  lines.push('<?xml version="1.0" encoding="UTF-8"?>')
  lines.push(`<rsl xmlns="${RSL_NS}" xmlns:dnr="${DNR_NS}">`)
  lines.push(`  <content url="${esc(contentUrl)}">`)
  lines.push('    <license>')

  if (rules.audience === 'DO_NOT_RESURRECT') {
    // A clear "no AI use of this person at all"
    lines.push('      <prohibits type="usage">all</prohibits>')
  } else {
    // A summoning pass lets an AI use released memories as input to answer (RSL "ai-input").
    // DNR never consents to training a model on the person, or to indexing them.
    lines.push('      <permits type="usage">ai-input</permits>')
    lines.push('      <prohibits type="usage">ai-train ai-index</prohibits>')
    if (rules.purpose === 'PRIVATE') {
      lines.push('      <permits type="user">personal non-commercial</permits>')
      lines.push('      <prohibits type="user">commercial</prohibits>')
    } else {
      lines.push('      <permits type="user">personal non-commercial commercial</permits>')
    }
  }
  lines.push('    </license>')
  lines.push('  </content>')

  // DNR extension: everything RSL has no field for
  lines.push(`  <dnr:rules audience="${rules.audience}" purpose="${rules.purpose}"${rules.expiry ? ` expiry="${new Date(rules.expiry * 1000).toISOString()}"` : ''}>`)
  for (const scope of rules.scopes) lines.push(`    <dnr:scope>${esc(scope)}</dnr:scope>`)
  if (rules.tokenId !== undefined) lines.push(`    <dnr:consentToken chain="eip155:11155111" id="${esc(rules.tokenId)}"/>`)
  if (rules.heirThreshold !== undefined && rules.heirCount !== undefined)
    lines.push(`    <dnr:heirQuorum required="${rules.heirThreshold}" of="${rules.heirCount}"/>`)
  lines.push(`    <dnr:deathTrigger>${rules.deathProof ? 'missed-heartbeat heir-quorum registrar-attestation challenge-window' : 'missed-heartbeat heir-quorum'}</dnr:deathTrigger>`)
  lines.push('    <dnr:access>summoning-pass</dnr:access>')
  lines.push('  </dnr:rules>')
  lines.push('</rsl>')
  return lines.join('\n') + '\n'
}

// ---------------------------------------------------------------- parsing

interface XmlNode {
  name: string // with prefix, as written
  attrs: Record<string, string>
  children: XmlNode[]
  text: string
}

const unesc = (v: string) =>
  v.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')

/** Strict parser for the subset RSL uses: elements, attributes, text, comments, CDATA. No DTDs. */
export function parseXml(xml: string): XmlNode {
  let i = 0
  const src = xml.replace(/^﻿/, '')
  const fail = (msg: string): never => {
    throw new RslError(`Not valid XML: ${msg} (at character ${i})`)
  }
  const skipMisc = () => {
    for (;;) {
      while (/\s/.test(src[i] ?? '')) i++
      if (src.startsWith('<?', i)) i = src.indexOf('?>', i) + 2 || fail('unterminated declaration')
      else if (src.startsWith('<!--', i)) i = src.indexOf('-->', i) + 3 || fail('unterminated comment')
      else if (src.startsWith('<!', i)) fail('DTDs are not allowed')
      else return
    }
  }
  const element = (): XmlNode => {
    if (src[i] !== '<') fail('expected an element')
    i++
    const name = /^[A-Za-z_][\w.:-]*/.exec(src.slice(i))?.[0] ?? fail('bad element name')
    i += name.length
    const attrs: Record<string, string> = {}
    for (;;) {
      while (/\s/.test(src[i] ?? '')) i++
      if (src.startsWith('/>', i)) {
        i += 2
        return { name, attrs, children: [], text: '' }
      }
      if (src[i] === '>') {
        i++
        break
      }
      const m = /^([A-Za-z_][\w.:-]*)\s*=\s*("([^"]*)"|'([^']*)')/.exec(src.slice(i)) ?? fail('bad attribute')
      if (m[1] in attrs) fail(`duplicate attribute ${m[1]}`)
      attrs[m[1]] = unesc(m[3] ?? m[4] ?? '')
      i += m[0].length
    }
    const node: XmlNode = { name, attrs, children: [], text: '' }
    for (;;) {
      if (src.startsWith('</', i)) {
        const close = `</${name}`
        if (!src.startsWith(close, i)) fail(`expected ${close}>`)
        i += close.length
        while (/\s/.test(src[i] ?? '')) i++
        if (src[i] !== '>') fail('bad closing tag')
        i++
        node.text = node.text.trim()
        return node
      }
      if (src.startsWith('<!--', i)) i = src.indexOf('-->', i) + 3 || fail('unterminated comment')
      else if (src.startsWith('<![CDATA[', i)) {
        const end = src.indexOf(']]>', i)
        if (end < 0) fail('unterminated CDATA')
        node.text += src.slice(i + 9, end)
        i = end + 3
      } else if (src[i] === '<') node.children.push(element())
      else if (i >= src.length) fail(`unclosed <${name}>`)
      else {
        const next = src.indexOf('<', i)
        node.text += unesc(src.slice(i, next < 0 ? src.length : next))
        i = next < 0 ? src.length : next
      }
    }
  }
  skipMisc()
  const root = element()
  skipMisc()
  if (i < src.length) fail('content after the root element')
  return root
}

export class RslError extends Error {}

export interface ImportResult {
  rules: Pick<DnrRules, 'scopes' | 'audience' | 'purpose' | 'expiry'>
  /** What came from the DNR extension versus what was inferred from RSL core */
  source: 'dnr-extension' | 'rsl-core'
  warnings: string[]
}

const tokens = (s: string) => s.split(/\s+/).filter(Boolean)

/** RSL 1.0 XML -> DNR rules. Prefers the DNR extension; falls back to RSL core with warnings. */
export function fromRsl(xml: string): ImportResult {
  const root = parseXml(xml)
  const local = (n: XmlNode) => n.name.split(':').pop()!
  const prefixOf = (n: XmlNode) => (n.name.includes(':') ? n.name.split(':')[0] : '')
  if (local(root) !== 'rsl' || prefixOf(root) !== '' || root.attrs.xmlns !== RSL_NS)
    throw new RslError(`Not an RSL 1.0 document: the root must be <rsl xmlns="${RSL_NS}">`)
  const dnrPrefix = Object.entries(root.attrs).find(([k, v]) => k.startsWith('xmlns:') && v === DNR_NS)?.[0].slice(6)
  const warnings: string[] = []

  // 1. DNR extension, if present: exact round-trip
  const ext = dnrPrefix ? root.children.find((c) => c.name === `${dnrPrefix}:rules`) : undefined
  if (ext) {
    const audience = ext.attrs.audience as Audience
    const purpose = ext.attrs.purpose as Purpose
    if (!AUDIENCES.includes(audience)) throw new RslError(`Unknown audience "${ext.attrs.audience}"`)
    if (!PURPOSES.includes(purpose)) throw new RslError(`Unknown purpose "${ext.attrs.purpose}"`)
    const scopes = ext.children.filter((c) => c.name === `${dnrPrefix}:scope`).map((c) => c.text)
    const expiry = ext.attrs.expiry ? Math.floor(Date.parse(ext.attrs.expiry) / 1000) : undefined
    if (ext.attrs.expiry && !Number.isFinite(expiry)) throw new RslError(`Bad expiry "${ext.attrs.expiry}"`)
    if (scopes.length === 0) throw new RslError('The DNR extension lists no scopes')
    warnings.push('Heirs, quorum and death proof are not imported: set them yourself; they are yours to choose.')
    return { rules: { scopes, audience, purpose, expiry }, source: 'dnr-extension', warnings }
  }

  // 2. RSL core only: map what RSL can say, and say what it cannot
  const license = root.children.find((c) => local(c) === 'content' && !prefixOf(c))?.children.find((c) => local(c) === 'license' && !prefixOf(c))
  if (!license) throw new RslError('The RSL document has no <content><license>')
  const list = (el: string, type: string) =>
    license.children.filter((c) => c.name === el && c.attrs.type === type).flatMap((c) => tokens(c.text))
  const permitsUsage = list('permits', 'usage')
  const prohibitsUsage = list('prohibits', 'usage')
  const permitsUser = list('permits', 'user')
  const prohibitsUser = list('prohibits', 'user')

  const aiInputAllowed =
    !prohibitsUsage.some((u) => ['all', 'ai-all', 'ai-input'].includes(u)) &&
    (permitsUsage.length === 0 || permitsUsage.some((u) => ['all', 'ai-all', 'ai-input'].includes(u)))
  const audience: Audience = aiInputAllowed ? 'FAMILY_ONLY' : 'DO_NOT_RESURRECT'
  if (aiInputAllowed)
    warnings.push('RSL has no "family only" audience, so the safer choice, family only, was used. Change it if you mean anyone.')

  const commercial = !prohibitsUser.includes('commercial') && (permitsUser.length === 0 || permitsUser.includes('commercial'))
  const purpose: Purpose = commercial && permitsUser.includes('commercial') ? 'COMMERCIAL' : 'PRIVATE'
  if (permitsUser.length === 0 && !prohibitsUser.includes('commercial'))
    warnings.push('The document does not say whether commercial use is allowed, so private only was used.')

  warnings.push('RSL has no voice, text or likeness scopes, so only "text" was selected.')
  if (license.children.some((c) => local(c) === 'payment'))
    warnings.push('Payment terms were ignored: DNR passes are free unless the estate sets a fee.')
  return { rules: { scopes: ['text'], audience, purpose }, source: 'rsl-core', warnings }
}
