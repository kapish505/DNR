import { describe, it, expect, vi, beforeEach } from 'vitest'
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts'
import { buildVaultCondition } from '@/lib/vault/condition'
import { buildSealChallenge } from '@/lib/challenge'
import { bytesToBase64, sha256Hex } from '@/lib/vault/crypto'

/**
 * The full accept path of /api/vault/seal, with the chain, storage and Kavach mocked.
 * Covers what the live API tests cannot reach without storage credentials.
 */

const PASS = '0xfC5E26304B5Bb76BfAF896818e5C85eC343C73ae'
const ZERO = '0x0000000000000000000000000000000000000000'

const env = vi.hoisted(() => ({
  owner: '0x0000000000000000000000000000000000000000' as string,
  state: 0,
  scopes: ['text'] as string[],
  commitment: '0x' + '0'.repeat(64),
  stored: undefined as any,
  puts: [] as any[],
}))

vi.mock('viem', async () => {
  const actual = await vi.importActual<typeof import('viem')>('viem')
  return {
    ...actual,
    createPublicClient: () => {
      const read = ({ functionName }: { functionName: string }) => {
        if (functionName === 'ownerOf') return env.owner
        if (functionName === 'getConsentRules') return [env.scopes, 1, 0, 9999999999n, env.state]
        if (functionName === 'rulesCommitment') return env.commitment
        throw new Error(`unexpected call ${functionName}`)
      }
      return {
        readContract: async (call: { functionName: string }) => read(call),
        // The route reads owner and rules in one multicall so one node answers both
        multicall: async ({ contracts }: { contracts: { functionName: string }[] }) =>
          contracts.map((call) => ({ status: 'success' as const, result: read(call) })),
      }
    },
  }
})

vi.mock('@/lib/vault/kavach', async () => {
  const actual = await vi.importActual<typeof import('@/lib/vault/kavach')>('@/lib/vault/kavach')
  return { ...actual, getStoredConditions: async () => env.stored }
})

vi.mock('@/lib/vaultStore', () => ({
  VaultNotConfiguredError: class extends Error {},
  putSealed: async (ciphertext: Uint8Array, manifest: any) => {
    env.puts.push({ ciphertext, manifest })
    return { data: 'k/data.enc', manifest: 'k/manifest.json' }
  },
}))

process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS = PASS
process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS = '0x1e69794e742D031a1536c7d037bd303aA28DD510'
const { POST } = await import('../seal/route')

const owner = privateKeyToAccount(generatePrivateKey())
const vaultId = 'Qm' + 'A'.repeat(44)

async function seal(signer = owner, scope = 'text', issuedAt = Math.floor(Date.now() / 1000)) {
  const ciphertext = new Uint8Array([9, 8, 7, 6, 5])
  const challenge = buildSealChallenge('7', scope, vaultId, await sha256Hex(ciphertext), issuedAt)
  const body = {
    tokenId: '7',
    scope,
    vaultId,
    iv: bytesToBase64(new Uint8Array(12)),
    ciphertext: bytesToBase64(ciphertext),
    filename: 'memories.txt',
    challenge,
    signature: await signer.signMessage({ message: challenge }),
  }
  const res = await POST({ json: async () => body } as any)
  return { status: res.status, body: await res.json() }
}

const ourRule = (scope = 'text') => ({
  owner: ZERO,
  aggregator: '[1]',
  conditions: [{ ...buildVaultCondition(PASS, '7', scope), contractAddress: PASS.toLowerCase() }],
})

describe('POST /api/vault/seal', () => {
  beforeEach(() => {
    env.owner = owner.address
    env.state = 0
    env.scopes = ['text']
    env.stored = ourRule()
    env.puts = []
  })

  it('stores a correctly sealed vault from the owner while ALIVE', async () => {
    const { status, body } = await seal()
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    expect(env.puts).toHaveLength(1)
    expect(env.puts[0].manifest.vaultId).toBe(vaultId)
    expect(env.puts[0].manifest.sealedBy).toBe(owner.address)
  })

  it('refuses a signer who is not the owner', async () => {
    const { status } = await seal(privateKeyToAccount(generatePrivateKey()))
    expect(status).toBe(403)
    expect(env.puts).toHaveLength(0)
  })

  it('refuses once the owner is DECEASED', async () => {
    env.state = 1
    expect((await seal()).body.error).toBe('token_not_alive')
  })

  it('refuses a scope the owner did not consent to', async () => {
    expect((await seal(owner, 'voice')).body.error).toBe('scope_not_consented')
  })

  it('refuses a stale challenge', async () => {
    expect((await seal(owner, 'text', Math.floor(Date.now() / 1000) - 3600)).body.error).toBe('invalid_challenge')
  })

  it('refuses a vault whose Kavach rule still has an owner (bypassable)', async () => {
    env.stored = { ...ourRule(), owner: owner.address }
    const { status, body } = await seal()
    expect(status).toBe(400)
    expect(body.error).toBe('vault_condition_mismatch')
    expect(env.puts).toHaveLength(0)
  })

  it('refuses a vault sealed under another scope or no rule at all', async () => {
    env.stored = ourRule('voice')
    expect((await seal()).body.error).toBe('vault_condition_mismatch')
    env.stored = undefined
    expect((await seal()).body.error).toBe('vault_condition_mismatch')
  })
})
