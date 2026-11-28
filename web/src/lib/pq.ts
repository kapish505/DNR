import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js'
import { bytesToHex, hexToBytes, keccak256, toBytes, type Hex } from 'viem'

/**
 * Spec 15: a post-quantum (ML-DSA-65, FIPS-204) signature over the consent record.
 * Library: @noble/post-quantum 0.7.1 — sign(msg, secretKey), verify(sig, msg, publicKey).
 *
 * Honest scope: this protects the consent RECORD against a future quantum forger. The vault is
 * still classical (Kavach key release and wallet signatures use secp256k1 ECDSA).
 */

export const ALGORITHM = 'ML-DSA-65'

/** The owner signs this once with their wallet; its hash seeds the key, so nothing secret is stored */
export const PQ_KEY_MESSAGE =
  'DNR post-quantum consent key v1\n\nSigning this creates the post-quantum key for your consent record. It costs nothing and moves no funds.'

export interface ConsentDocument {
  version: 1
  chainId: number
  consentToken: string
  tokenId: string
  scopes: string[]
  audience: number
  purpose: number
  expiry: string
  heirs: string[]
  heirThreshold: string
  heartbeatInterval: string
  deathProof: { registrars: string[]; challengeWindow: string } | null
  /** Spec 11: present only for private rules; then scopes, audience and purpose are the chain's empty defaults */
  privateRules?: string
}

export interface ConsentBundle {
  algorithm: typeof ALGORITHM
  document: ConsentDocument
  publicKey: Hex
  signature: Hex
}

/** Stable JSON: object keys sorted at every level, no whitespace */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value && typeof value === 'object')
    return `{${Object.keys(value as object)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson((value as Record<string, unknown>)[k])}`)
      .join(',')}}`
  return JSON.stringify(value)
}

/** The document as the chain describes it now (addresses lowercased, numbers as decimal strings) */
export function documentFromChain(r: {
  chainId: number
  consentToken: string
  tokenId: bigint
  scopes: readonly string[]
  audience: number
  purpose: number
  expiry: bigint
  heirs: readonly string[]
  heirThreshold: bigint
  heartbeatInterval: bigint
  registrars: readonly string[]
  challengeWindow: bigint
  rulesCommitment?: string
}): ConsentDocument {
  const isPrivate = !!r.rulesCommitment && BigInt(r.rulesCommitment) !== 0n
  return {
    ...(isPrivate ? { privateRules: r.rulesCommitment!.toLowerCase() } : {}),
    version: 1,
    chainId: r.chainId,
    consentToken: r.consentToken.toLowerCase(),
    tokenId: r.tokenId.toString(),
    scopes: [...r.scopes],
    audience: r.audience,
    purpose: r.purpose,
    expiry: r.expiry.toString(),
    heirs: r.heirs.map((h) => h.toLowerCase()),
    heirThreshold: r.heirThreshold.toString(),
    heartbeatInterval: r.heartbeatInterval.toString(),
    deathProof: r.registrars.length
      ? { registrars: r.registrars.map((a) => a.toLowerCase()), challengeWindow: r.challengeWindow.toString() }
      : null,
  }
}

/** Same wallet signature -> same 32-byte seed -> same key pair (P3) */
export function keysFromWalletSignature(walletSignature: Hex) {
  const seed = hexToBytes(keccak256(walletSignature))
  return ml_dsa65.keygen(seed)
}

export function signDocument(document: ConsentDocument, keys: { publicKey: Uint8Array; secretKey: Uint8Array }): ConsentBundle {
  const signature = ml_dsa65.sign(toBytes(canonicalJson(document)), keys.secretKey)
  return { algorithm: ALGORITHM, document, publicKey: bytesToHex(keys.publicKey), signature: bytesToHex(signature) }
}

export const bundleHash = (bundle: ConsentBundle): Hex => keccak256(toBytes(canonicalJson(bundle)))

export interface Verdict {
  signatureValid: boolean
  hashMatches: boolean | null // null when no expected hash was given
  matchesChain: boolean | null // null when no on-chain document was given
  reasons: string[]
}

/** P1: valid only if the signature holds, the hash is the anchored one and the rules still match */
export function verifyBundle(bundle: ConsentBundle, opts: { expectedHash?: Hex; onchain?: ConsentDocument } = {}): Verdict {
  const reasons: string[] = []
  let signatureValid = false
  try {
    signatureValid =
      bundle.algorithm === ALGORITHM &&
      ml_dsa65.verify(hexToBytes(bundle.signature), toBytes(canonicalJson(bundle.document)), hexToBytes(bundle.publicKey))
  } catch {
    signatureValid = false
  }
  if (!signatureValid) reasons.push('The post-quantum signature does not verify.')

  const hashMatches = opts.expectedHash ? bundleHash(bundle).toLowerCase() === opts.expectedHash.toLowerCase() : null
  if (hashMatches === false) reasons.push('This is not the document the owner anchored on chain.')

  const matchesChain = opts.onchain ? canonicalJson(bundle.document) === canonicalJson(opts.onchain) : null
  if (matchesChain === false) reasons.push('The rules changed after they were signed.')

  return { signatureValid, hashMatches, matchesChain, reasons }
}

/** Shape check for bundles arriving over HTTP */
export function isBundle(v: unknown): v is ConsentBundle {
  const b = v as ConsentBundle
  return (
    !!b &&
    b.algorithm === ALGORITHM &&
    typeof b.publicKey === 'string' && /^0x[0-9a-f]+$/i.test(b.publicKey) &&
    typeof b.signature === 'string' && /^0x[0-9a-f]+$/i.test(b.signature) &&
    !!b.document && b.document.version === 1 && typeof b.document.tokenId === 'string'
  )
}
