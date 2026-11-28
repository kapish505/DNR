import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js'
import {
  createPublicClient,
  decodeAbiParameters,
  hexToBytes,
  http,
  keccak256,
  parseAbiItem,
  toBytes,
  zeroAddress,
  type Address,
  type Hex,
  type PublicClient,
} from 'viem'
import { sepolia } from 'viem/chains'
import { consentTokenAbi } from './generated/abis.js'

/**
 * Spec 15 for AI apps: verify a record's post-quantum (ML-DSA-65) consent signature.
 * Mirrors web/src/lib/pq.ts (canonical document, verification) and web/src/lib/pqChain.ts (anchor lookup).
 */

export interface PqConfig {
  rpc: PublicClient
  logsRpcUrl: string
  consentToken: Address
  eas: Address
  pqSchema: Hex
  fromBlock: bigint
  vaultGateUrl?: string
}

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value && typeof value === 'object')
    return `{${Object.keys(value as object)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson((value as Record<string, unknown>)[k])}`)
      .join(',')}}`
  return JSON.stringify(value)
}

const attested = parseAbiItem('event Attested(address indexed recipient, address indexed attester, bytes32 uid, bytes32 indexed schemaUID)')
const transfer = parseAbiItem('event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)')
const getAttestationAbi = [
  {
    type: 'function',
    name: 'getAttestation',
    stateMutability: 'view',
    inputs: [{ name: 'uid', type: 'bytes32' }],
    outputs: [
      {
        type: 'tuple',
        components: [
          { name: 'uid', type: 'bytes32' },
          { name: 'schema', type: 'bytes32' },
          { name: 'time', type: 'uint64' },
          { name: 'expirationTime', type: 'uint64' },
          { name: 'revocationTime', type: 'uint64' },
          { name: 'refUID', type: 'bytes32' },
          { name: 'recipient', type: 'address' },
          { name: 'attester', type: 'address' },
          { name: 'revocable', type: 'bool' },
          { name: 'data', type: 'bytes' },
        ],
      },
    ],
  },
] as const

/** Logs over wide ranges in pages (public RPCs cap eth_getLogs) */
async function paged<T>(fetch: (from: bigint, to: bigint) => Promise<T[]>, from: bigint, to: bigint): Promise<T[]> {
  const out: T[] = []
  for (let start = from; start <= to; start += 50_000n) {
    const end = start + 49_999n < to ? start + 49_999n : to
    out.push(...(await fetch(start, end)))
  }
  return out
}

export async function verifyPqConsent(cfg: PqConfig, tokenId: bigint) {
  const logs = createPublicClient({ chain: sepolia, transport: http(cfg.logsRpcUrl) })
  const latest = await logs.getBlockNumber()

  const mints = await paged(
    (fromBlock, toBlock) => logs.getLogs({ address: cfg.consentToken, event: transfer, args: { from: zeroAddress, tokenId }, fromBlock, toBlock }),
    cfg.fromBlock,
    latest
  )
  const owner = mints[0]?.args.to as Address | undefined
  if (!owner) return { status: 'no_record', tokenId: tokenId.toString() }

  const anchors = await paged(
    (fromBlock, toBlock) => logs.getLogs({ address: cfg.eas, event: attested, args: { attester: owner, schemaUID: cfg.pqSchema }, fromBlock, toBlock }),
    cfg.fromBlock,
    latest
  )
  let anchor: { uid: Hex; hash: Hex; time: number } | null = null
  for (const log of [...anchors].reverse()) {
    const a = await cfg.rpc.readContract({ address: cfg.eas, abi: getAttestationAbi, functionName: 'getAttestation', args: [log.args.uid as Hex] })
    if (a.revocationTime !== 0n || a.attester.toLowerCase() !== owner.toLowerCase()) continue
    const [id, hash] = decodeAbiParameters([{ type: 'uint256' }, { type: 'bytes32' }], a.data)
    if (id === tokenId) {
      anchor = { uid: a.uid, hash, time: Number(a.time) }
      break
    }
  }
  if (!anchor) return { status: 'not_signed', tokenId: tokenId.toString(), owner }
  if (!cfg.vaultGateUrl) return { status: 'cannot_fetch', reason: 'Set VAULTGATE_URL to fetch the signed document', anchor }

  const res = await fetch(`${cfg.vaultGateUrl.replace(/\/$/, '')}/api/pq?hash=${anchor.hash}&tokenId=${tokenId}`)
  if (!res.ok) return { status: 'document_missing', anchor }
  const { bundle } = (await res.json()) as {
    bundle: { algorithm: string; document: Record<string, unknown>; publicKey: Hex; signature: Hex }
  }

  // The document as the chain describes the token now
  const [rules, hb, dp, commitment] = await cfg.rpc.multicall({
    contracts: [
      { address: cfg.consentToken, abi: consentTokenAbi, functionName: 'getConsentRules', args: [tokenId] },
      { address: cfg.consentToken, abi: consentTokenAbi, functionName: 'getHeartbeatConfig', args: [tokenId] },
      { address: cfg.consentToken, abi: consentTokenAbi, functionName: 'getDeathProof', args: [tokenId] },
      { address: cfg.consentToken, abi: consentTokenAbi, functionName: 'rulesCommitment', args: [tokenId] },
    ],
    allowFailure: false,
  })
  const registrars = dp[0] as readonly string[]
  const isPrivate = BigInt(commitment as string) !== 0n
  const onchain = {
    ...(isPrivate ? { privateRules: (commitment as string).toLowerCase() } : {}),
    version: 1,
    chainId: sepolia.id,
    consentToken: cfg.consentToken.toLowerCase(),
    tokenId: tokenId.toString(),
    scopes: [...(rules[0] as readonly string[])],
    audience: Number(rules[1]),
    purpose: Number(rules[2]),
    expiry: (rules[3] as bigint).toString(),
    heirs: (hb[2] as readonly string[]).map((h) => h.toLowerCase()),
    heirThreshold: (hb[3] as bigint).toString(),
    heartbeatInterval: (hb[1] as bigint).toString(),
    deathProof: registrars.length ? { registrars: registrars.map((r) => r.toLowerCase()), challengeWindow: BigInt(dp[1] as bigint).toString() } : null,
  }

  let signatureValid = false
  try {
    signatureValid =
      bundle.algorithm === 'ML-DSA-65' &&
      ml_dsa65.verify(hexToBytes(bundle.signature), toBytes(canonicalJson(bundle.document)), hexToBytes(bundle.publicKey))
  } catch {
    signatureValid = false
  }
  const hashMatches = keccak256(toBytes(canonicalJson(bundle))).toLowerCase() === anchor.hash.toLowerCase()
  const matchesChain = canonicalJson(bundle.document) === canonicalJson(onchain)

  return {
    status: signatureValid && hashMatches && matchesChain ? 'verified' : 'invalid',
    algorithm: 'ML-DSA-65',
    signatureValid,
    anchoredByOwner: hashMatches,
    matchesCurrentRules: matchesChain,
    owner,
    attestation: anchor.uid,
    signedAt: new Date(anchor.time * 1000).toISOString(),
    note: 'Protects the consent record against quantum forgery. Sealed memories are still protected by classical cryptography.',
  }
}
