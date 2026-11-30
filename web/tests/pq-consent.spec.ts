import { test, expect } from '@playwright/test'
import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { createPublicClient, createWalletClient, encodeAbiParameters, http, zeroAddress, zeroHash, type Address, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { sepolia } from 'viem/chains'
import { consentTokenAbi } from '../src/generated/abis'
import { PQ_KEY_MESSAGE, documentFromChain, keysFromWalletSignature, signDocument } from '../src/lib/pq'
import { parseFeatures } from '../config/features'

/**
 * Spec 15, live on Sepolia: the owner of a record signs it with ML-DSA, the bundle is stored,
 * its hash is anchored on EAS by the owner, and the public verify page confirms all three checks.
 * Runs only when the pqConsent flag is on. Uses the death-proof test owner (E2E_DP_OWNER_KEY).
 */

function loadEnv() {
  const file = join(__dirname, '..', '.env')
  if (!existsSync(file)) return
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2]
  }
}
loadEnv()

const flagOn = parseFeatures(process.env.FEATURES ?? process.env.NEXT_PUBLIC_FEATURES).pqConsent
const ready = /^0x[0-9a-fA-F]{64}$/.test(process.env.E2E_DP_OWNER_KEY ?? '')

const easAttestAbi = [
  {
    type: 'function',
    name: 'attest',
    stateMutability: 'payable',
    inputs: [
      {
        name: 'request',
        type: 'tuple',
        components: [
          { name: 'schema', type: 'bytes32' },
          {
            name: 'data',
            type: 'tuple',
            components: [
              { name: 'recipient', type: 'address' },
              { name: 'expirationTime', type: 'uint64' },
              { name: 'revocable', type: 'bool' },
              { name: 'refUID', type: 'bytes32' },
              { name: 'data', type: 'bytes' },
              { name: 'value', type: 'uint256' },
            ],
          },
        ],
      },
    ],
    outputs: [{ name: '', type: 'bytes32' }],
  },
] as const

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop', 'Runs once, not per viewport')
  test.skip(!flagOn, 'pqConsent flag is off')
  test.skip(!ready, 'Set E2E_DP_OWNER_KEY in web/.env')
})

test('post-quantum consent: sign, store, anchor, verify publicly', async ({ page, request }) => {
  test.setTimeout(6 * 60_000)
  const rpc = process.env.NEXT_PUBLIC_RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com'
  const CT = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as Address
  const EAS = process.env.NEXT_PUBLIC_EAS_ADDRESS as Address
  const SCHEMA = process.env.NEXT_PUBLIC_PQ_SCHEMA as Hex
  const owner = privateKeyToAccount(process.env.E2E_DP_OWNER_KEY as Hex)
  const pub = createPublicClient({ chain: sepolia, transport: http(rpc) })

  // A live record this owner still holds (a death-proof test record nobody attested)
  const balance = (await pub.readContract({ address: CT, abi: consentTokenAbi, functionName: 'balanceOf', args: [owner.address] })) as bigint
  test.skip(balance === 0n, 'The test owner holds no live record')
  let tokenId = -1n
  for (let id = 0n; id < 40n; id++) {
    const holder = await pub.readContract({ address: CT, abi: consentTokenAbi, functionName: 'ownerOf', args: [id] }).catch(() => null)
    if (holder && (holder as string).toLowerCase() === owner.address.toLowerCase()) {
      tokenId = id
      break
    }
  }
  expect(tokenId).toBeGreaterThanOrEqual(0n)

  // 1. Sign the record as the chain describes it now
  const [rules, hb, dp, commitment] = await pub.multicall({
    contracts: [
      { address: CT, abi: consentTokenAbi, functionName: 'getConsentRules', args: [tokenId] },
      { address: CT, abi: consentTokenAbi, functionName: 'getHeartbeatConfig', args: [tokenId] },
      { address: CT, abi: consentTokenAbi, functionName: 'getDeathProof', args: [tokenId] },
      { address: CT, abi: consentTokenAbi, functionName: 'rulesCommitment', args: [tokenId] },
    ],
    allowFailure: false,
  })
  const document = documentFromChain({
    chainId: sepolia.id, consentToken: CT, tokenId,
    scopes: rules[0], audience: Number(rules[1]), purpose: Number(rules[2]), expiry: rules[3],
    heirs: hb[2], heirThreshold: hb[3], heartbeatInterval: hb[1],
    registrars: dp[0], challengeWindow: BigInt(dp[1]), rulesCommitment: commitment,
  })
  const bundle = signDocument(document, keysFromWalletSignature(await owner.signMessage({ message: PQ_KEY_MESSAGE })))

  // 2. Store it; a bundle with a broken signature is refused
  const stored = await request.post('/api/pq', { data: { bundle } })
  expect(stored.status(), await stored.text()).toBe(200)
  const { hash } = await stored.json()
  const forged = await request.post('/api/pq', { data: { bundle: { ...bundle, document: { ...bundle.document, purpose: 1 - bundle.document.purpose } } } })
  expect(forged.status()).toBe(400)

  // 3. The owner anchors the hash on EAS
  const tx = await createWalletClient({ account: owner, chain: sepolia, transport: http(rpc) }).writeContract({
    address: EAS, abi: easAttestAbi, functionName: 'attest',
    args: [{ schema: SCHEMA, data: { recipient: zeroAddress, expirationTime: 0n, revocable: true, refUID: zeroHash, data: encodeAbiParameters([{ type: 'uint256' }, { type: 'bytes32' }], [tokenId, hash]), value: 0n } }],
  })
  expect((await pub.waitForTransactionReceipt({ hash: tx, timeout: 180_000 })).status).toBe('success')

  // 4. The public verify page confirms signature, anchor and current rules
  await expect
    .poll(
      async () => {
        await page.goto(`/verify/${tokenId}`)
        await page.getByRole('heading', { level: 1 }).filter({ hasNotText: 'Checking' }).waitFor({ timeout: 60_000 })
        return page.getByRole('heading', { level: 1 }).innerText()
      },
      { timeout: 180_000, intervals: [10_000] } // the logs RPC may index the new attestation a little later
    )
    .toMatch(/Signature\s+holds/i)
})
