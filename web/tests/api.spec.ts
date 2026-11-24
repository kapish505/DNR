import { test, expect } from '@playwright/test'
import { privateKeyToAccount } from 'viem/accounts'
import { createHash } from 'crypto'

/**
 * HTTP contract tests for the gate, run against a live server and the deployed
 * Sepolia contracts. No login needed. Each test checks one security property.
 */

// Anvil's well-known public test key: never a grantee or owner of anything real
const stranger = privateKeyToAccount(
  '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d'
)
// Pass and token IDs far beyond anything minted
const NO_PASS = '999999'
const NO_TOKEN = '999999'

test.describe.configure({ mode: 'parallel' })
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop', 'API tests run once, not per viewport')
})

test('vault gate is up', async ({ request }) => {
  const res = await request.get('/api/vault/health')
  expect(res.status()).toBe(200)
  expect((await res.json()).status).toBe('ok')
})

test('nonce is fresh and bound to pass and scope', async ({ request }) => {
  const res = await request.post('/api/vault/nonce', { data: { passId: NO_PASS, scope: 'text' } })
  expect(res.status()).toBe(200)
  const { nonce, challenge } = await res.json()
  expect(nonce).toMatch(/^[0-9a-f]{64}$/)
  expect(challenge).toMatch(new RegExp(`^dnr\\|${NO_PASS}\\|text\\|${nonce}\\|\\d+$`))
})

test('no valid pass means no ciphertext, and a nonce cannot be replayed', async ({ request }) => {
  const { nonce, challenge } = await (
    await request.post('/api/vault/nonce', { data: { passId: NO_PASS, scope: 'text' } })
  ).json()
  const signature = await stranger.signMessage({ message: challenge })
  const body = { passId: NO_PASS, scope: 'text', nonce, challenge, signature }

  const first = await request.post('/api/vault/sealed', { data: body })
  expect(first.status()).toBe(403)
  const firstBody = await first.json()
  expect(firstBody.ciphertext).toBeUndefined()
  expect(firstBody.vaultId).toBeUndefined()

  const replay = await request.post('/api/vault/sealed', { data: body })
  expect(replay.status()).toBe(401)
  expect((await replay.json()).error).toBe('invalid_nonce')
})

test('challenge must match the request it signs', async ({ request }) => {
  const { nonce, challenge } = await (
    await request.post('/api/vault/nonce', { data: { passId: NO_PASS, scope: 'text' } })
  ).json()
  const signature = await stranger.signMessage({ message: challenge })
  const res = await request.post('/api/vault/sealed', {
    data: { passId: NO_PASS, scope: 'voice', nonce, challenge, signature },
  })
  expect(res.status()).toBe(400)
  expect((await res.json()).error).toBe('challenge_mismatch')
})

test('a seance cannot start without a valid pass', async ({ request }) => {
  const timestamp = Math.floor(Date.now() / 1000)
  const res = await request.post(`/api/seance/${NO_PASS}`, {
    data: { granteeSignature: '0x' + '11'.repeat(65), timestamp },
  })
  expect(res.status()).toBe(403)
  expect((await res.json()).error).toBe('pass_invalid')
})

test('voice requires a seance session', async ({ request }) => {
  const res = await request.post('/api/polly/synthesize', {
    data: { passId: NO_PASS, sessionToken: 'forged', text: 'hello' },
  })
  expect(res.status()).toBe(401)
})

const VAULT_ID = 'Qm' + '1'.repeat(44)
const ciphertext = Buffer.from('not really encrypted')
const ivB64 = Buffer.alloc(12).toString('base64')

test('sealing needs a fresh challenge bound to the exact ciphertext and vault', async ({ request }) => {
  const res = await request.post('/api/vault/seal', {
    data: {
      tokenId: NO_TOKEN,
      scope: 'text',
      vaultId: VAULT_ID,
      iv: ivB64,
      ciphertext: ciphertext.toString('base64'),
      filename: 'm.txt',
      signature: '0x12',
      challenge: `dnr-seal|${NO_TOKEN}|text|${VAULT_ID}|${'0'.repeat(64)}|${Math.floor(Date.now() / 1000)}`,
    },
  })
  expect(res.status()).toBe(400)
  expect((await res.json()).error).toBe('invalid_challenge')
})

test('sealing into a token that does not exist is refused', async ({ request }) => {
  const sha = createHash('sha256').update(ciphertext).digest('hex')
  const challenge = `dnr-seal|${NO_TOKEN}|text|${VAULT_ID}|${sha}|${Math.floor(Date.now() / 1000)}`
  const res = await request.post('/api/vault/seal', {
    data: {
      tokenId: NO_TOKEN,
      scope: 'text',
      vaultId: VAULT_ID,
      iv: ivB64,
      ciphertext: ciphertext.toString('base64'),
      filename: 'm.txt',
      signature: await stranger.signMessage({ message: challenge }),
      challenge,
    },
  })
  expect(res.status()).toBe(404)
})

test('sealing rejects ids that are not Kavach vault ids', async ({ request }) => {
  const res = await request.post('/api/vault/seal', {
    data: { tokenId: '0', scope: 'text', vaultId: 'not-a-vault', iv: ivB64, ciphertext: 'AA==', filename: 'm.txt', signature: '0x12', challenge: 'x' },
  })
  expect(res.status()).toBe(400)
})

test('faucet refuses unauthenticated callers', async ({ request }) => {
  const res = await request.post('/api/faucet', { headers: { authorization: 'Bearer forged' } })
  // 503 until Privy and the faucet key are configured, 401 once they are
  expect([401, 503]).toContain(res.status())
})
