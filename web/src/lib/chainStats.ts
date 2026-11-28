import { createPublicClient, http, type Address, type PublicClient } from 'viem'
import { consentTokenAbi, summoningPassAbi } from '@/generated/abis'
import { chain, logsRpcUrl } from './chain'

/** Client for event history only (see logsRpcUrl). */
export const logsClient = createPublicClient({ chain, transport: http(logsRpcUrl) }) as PublicClient

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000' as const

/** First block to scan for logs. Set NEXT_PUBLIC_DEPLOY_BLOCK to the deployment block. */
export function getDeployBlock(): bigint {
  const raw = process.env.NEXT_PUBLIC_DEPLOY_BLOCK
  return raw && /^\d+$/.test(raw) ? BigInt(raw) : 0n
}

const DEFAULT_PAGE = 10_000n
const MIN_PAGE = 500n

function pageSize(): bigint {
  const raw = process.env.NEXT_PUBLIC_LOG_PAGE_SIZE
  return raw && /^\d+$/.test(raw) && BigInt(raw) >= MIN_PAGE ? BigInt(raw) : DEFAULT_PAGE
}

/**
 * Read logs from `fromBlock` to `toBlock` in windows, because public RPCs cap
 * eth_getLogs block ranges. On a rejected window the size halves and retries.
 */
export async function pagedLogs<T>(
  fetchRange: (fromBlock: bigint, toBlock: bigint) => Promise<T[]>,
  fromBlock: bigint,
  toBlock: bigint
): Promise<T[]> {
  const out: T[] = []
  let step = pageSize()
  let start = fromBlock
  let throttled = 0
  while (start <= toBlock) {
    const end = start + step - 1n < toBlock ? start + step - 1n : toBlock
    try {
      out.push(...(await fetchRange(start, end)))
      start = end + 1n
      throttled = 0
    } catch (error) {
      // Rate limited: the range was fine, so wait and retry it (smaller ranges would only mean more requests)
      if (isRateLimited(error) && throttled < 4) {
        throttled++
        await new Promise((r) => setTimeout(r, 800 * 2 ** throttled))
        continue
      }
      if (step <= MIN_PAGE) throw error
      step = step / 2n
    }
  }
  return out
}

function isRateLimited(error: unknown): boolean {
  const e = error as { status?: number; code?: number; message?: string; details?: string; cause?: unknown }
  const text = `${e?.message ?? ''} ${e?.details ?? ''}`
  return e?.status === 429 || e?.code === 429 || /429|too many requests|rate limit/i.test(text) || (!!e?.cause && e.cause !== error && isRateLimited(e.cause))
}

export interface ChainStats {
  consentIds: bigint[]
  passIds: bigint[]
  revocations: number
}

/**
 * Derive counts from on-chain events (the contracts expose no counters).
 * Consent tokens: ERC-721 Transfer from the zero address. Passes: PassMinted.
 */
export async function fetchChainStats(
  client: PublicClient,
  consentToken: Address,
  summoningPass: Address
): Promise<ChainStats> {
  const fromBlock = getDeployBlock()
  const toBlock = await client.getBlockNumber()

  const [mints, passMints, revokes] = await Promise.all([
    pagedLogs(
      (from, to) =>
        client.getContractEvents({
          address: consentToken,
          abi: consentTokenAbi,
          eventName: 'Transfer',
          args: { from: ZERO_ADDRESS },
          fromBlock: from,
          toBlock: to,
        }),
      fromBlock,
      toBlock
    ),
    pagedLogs(
      (from, to) =>
        client.getContractEvents({
          address: summoningPass,
          abi: summoningPassAbi,
          eventName: 'PassMinted',
          fromBlock: from,
          toBlock: to,
        }),
      fromBlock,
      toBlock
    ),
    pagedLogs(
      (from, to) =>
        client.getContractEvents({
          address: summoningPass,
          abi: summoningPassAbi,
          eventName: 'PassRevoked',
          fromBlock: from,
          toBlock: to,
        }),
      fromBlock,
      toBlock
    ),
  ])

  return {
    consentIds: mints.map((log) => log.args.tokenId as bigint),
    passIds: passMints.map((log) => log.args.passId as bigint),
    revocations: revokes.length,
  }
}
