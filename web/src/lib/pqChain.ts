import { createPublicClient, decodeAbiParameters, http, parseAbiItem, zeroAddress, type Address, type Hex } from 'viem'
import { consentTokenAbi } from '@/generated/abis'
import { chain, rpcUrl } from '@/lib/chain'
import { logsClient, getDeployBlock, pagedLogs } from '@/lib/chainStats'
import { documentFromChain, type ConsentDocument } from '@/lib/pq'

/** Spec 15, chain side: rebuild the consent document from the chain, and find the owner's EAS anchor */

const client = createPublicClient({ chain, transport: http(rpcUrl) })
const CONSENT_TOKEN = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as Address
const EAS = process.env.NEXT_PUBLIC_EAS_ADDRESS as Address
const PQ_SCHEMA = process.env.NEXT_PUBLIC_PQ_SCHEMA as Hex

const easGetAttestation = [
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

const attestedEvent = parseAbiItem(
  'event Attested(address indexed recipient, address indexed attester, bytes32 uid, bytes32 indexed schemaUID)'
)
const transferEvent = parseAbiItem('event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)')

/** The consent document exactly as the chain describes the token now (one multicall: one node answers) */
export async function readOnchainDocument(tokenId: bigint): Promise<ConsentDocument | null> {
  const [rules, hb, dp, commitment] = await client.multicall({
    contracts: [
      { address: CONSENT_TOKEN, abi: consentTokenAbi, functionName: 'getConsentRules', args: [tokenId] },
      { address: CONSENT_TOKEN, abi: consentTokenAbi, functionName: 'getHeartbeatConfig', args: [tokenId] },
      { address: CONSENT_TOKEN, abi: consentTokenAbi, functionName: 'getDeathProof', args: [tokenId] },
      { address: CONSENT_TOKEN, abi: consentTokenAbi, functionName: 'rulesCommitment', args: [tokenId] },
    ],
  })
  if (rules.status !== 'success' || hb.status !== 'success' || dp.status !== 'success' || commitment.status !== 'success') return null
  const [scopes, audience, purpose, expiry] = rules.result
  const [, interval, heirs, heirThreshold] = hb.result
  if (!heirs.length) return null // no such token
  const [registrars, challengeWindow] = dp.result
  return documentFromChain({
    chainId: chain.id,
    consentToken: CONSENT_TOKEN,
    tokenId,
    scopes,
    audience: Number(audience),
    purpose: Number(purpose),
    expiry,
    heirs,
    heirThreshold,
    heartbeatInterval: interval,
    registrars,
    challengeWindow: BigInt(challengeWindow),
    rulesCommitment: commitment.result as string,
  })
}

/** Who minted the token: the only address whose anchor counts (after death the token sits in custody) */
export async function originalOwner(tokenId: bigint): Promise<Address | null> {
  const latest = await logsClient.getBlockNumber()
  const logs = await pagedLogs(
    (fromBlock, toBlock) =>
      logsClient.getLogs({ address: CONSENT_TOKEN, event: transferEvent, args: { from: zeroAddress, tokenId }, fromBlock, toBlock }),
    getDeployBlock(),
    latest
  )
  return (logs[0]?.args.to as Address | undefined) ?? null
}

export interface Anchor {
  uid: Hex
  hash: Hex
  attester: Address
  time: number
}

/** The newest unrevoked post-quantum anchor for this token made by its original owner */
export async function findAnchor(tokenId: bigint, owner: Address): Promise<Anchor | null> {
  const latest = await logsClient.getBlockNumber()
  const logs = await pagedLogs(
    (fromBlock, toBlock) =>
      logsClient.getLogs({ address: EAS, event: attestedEvent, args: { attester: owner, schemaUID: PQ_SCHEMA }, fromBlock, toBlock }),
    getDeployBlock(),
    latest
  )
  for (const log of [...logs].reverse()) {
    const uid = log.args.uid as Hex
    const a = await client.readContract({ address: EAS, abi: easGetAttestation, functionName: 'getAttestation', args: [uid] })
    if (a.revocationTime !== 0n || a.attester.toLowerCase() !== owner.toLowerCase() || a.schema.toLowerCase() !== PQ_SCHEMA.toLowerCase()) continue
    const [id, hash] = decodeAbiParameters([{ type: 'uint256' }, { type: 'bytes32' }], a.data)
    if (id === tokenId) return { uid, hash, attester: a.attester, time: Number(a.time) }
  }
  return null
}
