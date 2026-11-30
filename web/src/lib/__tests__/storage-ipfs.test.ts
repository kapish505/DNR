import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * Spec 12: IPFS is the store and Supabase only a cache. These tests run with Supabase unset
 * (a wiped or missing cache), Pinata and the registry replaced by in-memory fakes.
 */

const env = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_FEATURES = 'ipfsStorage'
  process.env.PINATA_JWT = 'test-jwt'
  process.env.NEXT_PUBLIC_DNR_REGISTRY = '0x00000000000000000000000000000000000000aa'
  delete process.env.SUPABASE_URL
  return { pinned: new Map<string, Uint8Array>(), registry: new Map<string, string>(), n: 0 }
})

vi.mock('@/lib/ipfs', () => ({
  ipfsConfigured: () => true,
  pin: async (bytes: Uint8Array | string) => {
    const cid = `bafkrei${'a'.repeat(20)}${env.n++}`
    env.pinned.set(cid, typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes)
    return cid
  },
  pinJson: async (value: unknown) => {
    const cid = `bafkrei${'b'.repeat(20)}${env.n++}`
    env.pinned.set(cid, new TextEncoder().encode(JSON.stringify(value)))
    return cid
  },
  fetchCid: async (cid: string) => {
    const b = env.pinned.get(cid)
    if (!b) throw new Error('not pinned')
    return b
  },
  fetchJson: async (cid: string) => JSON.parse(new TextDecoder().decode(env.pinned.get(cid)!)),
}))

vi.mock('viem', async () => {
  const actual = await vi.importActual<typeof import('viem')>('viem')
  return {
    ...actual,
    createPublicClient: () => ({
      readContract: async ({ functionName, args }: { functionName: string; args: [bigint] }) => {
        if (functionName === 'vaultIndex') return env.registry.get(args[0].toString()) ?? ''
        throw new Error(`unexpected ${functionName}`)
      },
    }),
  }
})

const { putSealed, getSealed, putJson, getJson } = await import('@/lib/vaultStore')
const { sha256Hex } = await import('@/lib/vault/crypto')

const manifest = async (tokenId: string, scope: string, data: Uint8Array) => ({
  tokenId, scope, vaultId: 'Qm' + '1'.repeat(44), iv: 'AAAAAAAAAAAAAAAA', filename: 'm.txt',
  sha256: await sha256Hex(data), size: data.length, sealedAt: 1, sealedBy: '0x1', challenge: 'c', signature: '0x',
})

describe('IPFS vault storage (spec 12)', () => {
  beforeEach(() => {
    env.pinned.clear()
    env.registry.clear()
  })

  it('pins ciphertext and manifest, and returns an index CID listing them', async () => {
    const data = new Uint8Array([1, 2, 3])
    const out = await putSealed(data, await manifest('7', 'text', data))
    expect(out.indexCid).toBeTruthy()
    const index = JSON.parse(new TextDecoder().decode(env.pinned.get(out.indexCid!)!))
    expect(index.tokenId).toBe('7')
    expect(index.entries['memory:text'].hash).toBe(await sha256Hex(data))
  })

  it('reads a sealed item back from IPFS alone, once the chain points at the index', async () => {
    const data = new Uint8Array([9, 8, 7, 6])
    const out = await putSealed(data, await manifest('7', 'voice', data))
    env.registry.set('7', out.indexCid!) // the owner's setVaultIndex
    const read = await getSealed('7', 'voice')
    expect(read && Array.from(read.ciphertext)).toEqual([9, 8, 7, 6])
    expect(read?.manifest.scope).toBe('voice')
  })

  it('without the on-chain pointer and without a cache, there is nothing to read', async () => {
    const data = new Uint8Array([1])
    await putSealed(data, await manifest('8', 'text', data))
    expect(await getSealed('8', 'text')).toBeNull()
  })

  it('refuses content that does not match its manifest, or fails the seal check', async () => {
    const data = new Uint8Array([5, 5, 5])
    const out = await putSealed(data, await manifest('9', 'text', data))
    env.registry.set('9', out.indexCid!)
    expect(await getSealed('9', 'text', async () => false)).toBeNull()
    const index = JSON.parse(new TextDecoder().decode(env.pinned.get(out.indexCid!)!))
    env.pinned.set(index.entries['memory:text'].cid, new Uint8Array([6, 6, 6])) // a gateway lies
    expect(await getSealed('9', 'text')).toBeNull()
  })

  it('keeps every entry when items are added one after another', async () => {
    const a = new Uint8Array([1])
    const first = await putSealed(a, await manifest('10', 'text', a))
    env.registry.set('10', first.indexCid!)
    const second = await putJson('rules/10.json', { sealed: true }, { tokenId: '10', key: 'rules' })
    env.registry.set('10', second!)
    const index = JSON.parse(new TextDecoder().decode(env.pinned.get(second!)!))
    expect(Object.keys(index.entries).sort()).toEqual(['memory:text', 'rules'])
    expect(await getJson('rules/10.json', { tokenId: '10', key: 'rules' })).toEqual({ sealed: true })
  })
})
