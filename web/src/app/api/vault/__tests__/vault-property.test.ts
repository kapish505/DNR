import { describe, it, expect, vi, beforeEach } from 'vitest'
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts'

/**
 * Property: /api/vault/sealed returns ciphertext IF AND ONLY IF
 *   the pass is valid (isValid) AND the signer is the pass grantee AND the scope is on the pass.
 * Runs the real route with the chain and storage mocked, over random combinations.
 * (The key itself is gated again by Kavach's on-chain hasValidPass check, verified live.)
 */

const chain = vi.hoisted(() => ({
  isValid: true,
  grantee: '0x0000000000000000000000000000000000000000' as `0x${string}`,
  scopes: ['text'] as string[],
}))

vi.mock('viem', async () => {
  const actual = await vi.importActual<typeof import('viem')>('viem')
  return {
    ...actual,
    createPublicClient: () => {
      const read = ({ functionName }: { functionName: string }) => {
        if (functionName === 'isValid') return chain.isValid
        if (functionName === 'getPassDetails') return [7n, chain.grantee, 9999999999n, chain.scopes, 1, 0, !chain.isValid]
        throw new Error(`unexpected call ${functionName}`)
      }
      return {
        readContract: async (call: { functionName: string }) => read(call),
        // The route reads details and validity in one multicall so one node answers both
        multicall: async ({ contracts }: { contracts: { functionName: string }[] }) =>
          contracts.map((call) => ({ status: 'success' as const, result: read(call) })),
      }
    },
  }
})

vi.mock('@/lib/vaultStore', () => ({
  VaultNotConfiguredError: class extends Error {},
  getSealed: async () => ({
    ciphertext: new Uint8Array([1, 2, 3]),
    manifest: { vaultId: 'Qm' + '1'.repeat(44), iv: 'AAAAAAAAAAAAAAAA', sha256: 'ab' },
  }),
}))

const { POST } = await import('../sealed/route')
const { nonceStore } = await import('@/lib/nonce-store')

async function request(signer: ReturnType<typeof privateKeyToAccount>, scope: string) {
  const { nonce, issuedAt } = await nonceStore.generate('3', scope)
  const challenge = `dnr|3|${scope}|${nonce}|${issuedAt}`
  const body = { passId: '3', scope, nonce, challenge, signature: await signer.signMessage({ message: challenge }) }
  const res = await POST({ json: async () => body } as any)
  return { status: res.status, body: await res.json() }
}

describe('vault gate property: no valid pass, no ciphertext', () => {
  const grantee = privateKeyToAccount(generatePrivateKey())
  const stranger = privateKeyToAccount(generatePrivateKey())

  beforeEach(() => {
    chain.grantee = grantee.address
  })

  it('releases ciphertext only when pass valid AND signer is grantee AND scope on pass (300 random cases)', async () => {
    let released = 0
    for (let i = 0; i < 300; i++) {
      chain.isValid = Math.random() < 0.5
      const signerIsGrantee = Math.random() < 0.5
      const scopeOnPass = Math.random() < 0.5
      chain.scopes = scopeOnPass ? ['text', 'voice'] : ['voice']

      const { status, body } = await request(signerIsGrantee ? grantee : stranger, 'text')
      const shouldRelease = chain.isValid && signerIsGrantee && scopeOnPass

      if (shouldRelease) {
        released++
        expect(status).toBe(200)
        expect(body.ciphertext).toBeTypeOf('string')
      } else {
        expect(status).toBeGreaterThanOrEqual(400)
        expect(body.ciphertext).toBeUndefined()
        expect(body.vaultId).toBeUndefined()
      }
    }
    expect(released).toBeGreaterThan(0)
  })

  it('a revoked or expired pass is refused even for the grantee', async () => {
    chain.isValid = false
    chain.scopes = ['text']
    const { status, body } = await request(grantee, 'text')
    expect(status).toBe(403)
    expect(body.error).toBe('pass_invalid')
  })

  it('a used nonce never works twice', async () => {
    chain.isValid = true
    chain.scopes = ['text']
    const { nonce, issuedAt } = await nonceStore.generate('3', 'text')
    const challenge = `dnr|3|text|${nonce}|${issuedAt}`
    const body = { passId: '3', scope: 'text', nonce, challenge, signature: await grantee.signMessage({ message: challenge }) }
    expect((await POST({ json: async () => body } as any)).status).toBe(200)
    const replay = await POST({ json: async () => body } as any)
    expect(replay.status).toBe(401)
  })
})
