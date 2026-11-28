import { createPublicClient, http, type Address } from 'viem'
import { chain, rpcUrl } from '@/lib/chain'
import { dnrRegistryAbi } from '@/generated/abis'
import { fetchJson, pinJson } from '@/lib/ipfs'

/**
 * Spec 12: each token's vault index, a small JSON document on IPFS listing the CIDs of everything
 * sealed for it (memories per scope, the private rules, the post-quantum bundle). The chain holds the
 * index's CID (DnrRegistry.vaultIndex, set by the owner), so the vault survives a wiped cache.
 *
 * Server only. Supabase keeps a copy of the newest index as a cache (cacheGet/cachePut are injected
 * by vaultStore so this module has no storage dependency).
 */

export interface IndexEntry {
  cid: string
  /** memories: the manifest's CID (vault id, IV, the owner's seal signature) */
  manifest?: string
  /** sha256 (ciphertext) or keccak256 (PQ bundle) of the pinned content */
  hash?: string
  at: number
}

export interface VaultIndex {
  version: 1
  chainId: number
  consentToken: string
  tokenId: string
  updatedAt: number
  /** "memory:text", "memory:voice", "rules", "pq" */
  entries: Record<string, IndexEntry>
}

const client = createPublicClient({ chain, transport: http(rpcUrl) })
const REGISTRY = process.env.NEXT_PUBLIC_DNR_REGISTRY as Address | undefined

export interface IndexCache {
  get(tokenId: string): Promise<{ cid: string; index: VaultIndex } | null>
  put(tokenId: string, value: { cid: string; index: VaultIndex }): Promise<void>
}

/** The index CID the chain points at, or null */
export async function onchainIndexCid(tokenId: string): Promise<string | null> {
  if (!REGISTRY) return null
  const cid = (await client.readContract({ address: REGISTRY, abi: dnrRegistryAbi, functionName: 'vaultIndex', args: [BigInt(tokenId)] })) as string
  return cid || null
}

function emptyIndex(tokenId: string): VaultIndex {
  return {
    version: 1,
    chainId: chain.id,
    consentToken: (process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS ?? '').toLowerCase(),
    tokenId,
    updatedAt: 0,
    entries: {},
  }
}

const isIndex = (v: unknown, tokenId: string): v is VaultIndex =>
  !!v && (v as VaultIndex).version === 1 && (v as VaultIndex).tokenId === tokenId && typeof (v as VaultIndex).entries === 'object'

/**
 * The newest index we can find: the cached copy (it may be ahead of the chain while the owner's
 * transaction is pending) or the one the chain points at, whichever was updated last.
 */
export async function currentIndex(tokenId: string, cache: IndexCache): Promise<VaultIndex> {
  const [cached, cid] = await Promise.all([cache.get(tokenId).catch(() => null), onchainIndexCid(tokenId).catch(() => null)])
  let onchain: VaultIndex | null = null
  if (cid && cid !== cached?.cid) {
    const fetched = await fetchJson<unknown>(cid).catch(() => null)
    if (isIndex(fetched, tokenId)) onchain = fetched
  }
  const candidates = [cached?.index, onchain].filter((v): v is VaultIndex => isIndex(v, tokenId))
  return candidates.sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? emptyIndex(tokenId)
}

/** Add or replace one entry, pin the new index, cache it; returns the CID the owner should put on chain */
export async function addToIndex(tokenId: string, key: string, entry: IndexEntry, cache: IndexCache): Promise<string> {
  const base = await currentIndex(tokenId, cache)
  const index: VaultIndex = { ...base, updatedAt: Math.max(Date.now(), base.updatedAt + 1), entries: { ...base.entries, [key]: entry } }
  const cid = await pinJson(index, `dnr-index-${tokenId}.json`)
  await cache.put(tokenId, { cid, index }).catch(() => undefined)
  return cid
}

/** One entry, from the cache or (if the cache was wiped) from the index on chain */
export async function readIndexEntry(tokenId: string, key: string, cache: IndexCache): Promise<IndexEntry | null> {
  return (await currentIndex(tokenId, cache)).entries[key] ?? null
}
