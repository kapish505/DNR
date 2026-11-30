import { test, expect } from '@playwright/test'
import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { createPublicClient, createWalletClient, http, toHex, type Address, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { sepolia } from 'viem/chains'
import { Noir } from '@noir-lang/noir_js'
import { Barretenberg, UltraHonkBackend } from '@aztec/bb.js'
import { consentTokenAbi, summoningPassAbi } from '../src/generated/abis'
import { SALT_MESSAGE, commitRules, saltFrom, scopeMask, type PrivateRules } from '../src/lib/privateRules'
import { parseFeatures } from '../config/features'

/**
 * Spec 11, live on Sepolia: the owner mints with private rules (only a commitment on chain), the
 * heir declares the death, proves a request with bb.js (the library the browser uses), and the
 * pass is minted. A request outside the rules is refused. Runs only with the privateRules flag on.
 * Wallets: E2E_DP_OWNER_KEY (owner) and E2E_DP_HEIR1_KEY (heir) in web/.env.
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

const flagOn = parseFeatures(process.env.FEATURES ?? process.env.NEXT_PUBLIC_FEATURES).privateRules
const key = (k: string) => (/^0x[0-9a-fA-F]{64}$/.test(process.env[k] ?? '') ? (process.env[k] as Hex) : null)

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop', 'Runs once, not per viewport')
  test.skip(!flagOn, 'privateRules flag is off')
  test.skip(!key('E2E_DP_OWNER_KEY') || !key('E2E_DP_HEIR1_KEY'), 'Set E2E_DP_OWNER_KEY and E2E_DP_HEIR1_KEY in web/.env')
})

async function prove(rules: PrivateRules, salt: bigint, commitment: Hex, req: { scopes: string[]; audience: number; purpose: number }) {
  const circuit = JSON.parse(readFileSync(join(__dirname, '..', 'public', 'zk', 'private_rules.json'), 'utf8'))
  const { witness } = await new Noir(circuit).execute({
    scopes: scopeMask(rules.scopes), audience: rules.audience, purpose: rules.purpose, salt: salt.toString(), commitment,
    req_scopes: scopeMask(req.scopes), req_audience: req.audience, req_purpose: req.purpose,
  })
  const api = await Barretenberg.new({ threads: 1 })
  try {
    return toHex((await new UltraHonkBackend(circuit.bytecode, api).generateProof(witness, { verifierTarget: 'evm' })).proof)
  } finally {
    await api.destroy()
  }
}

test('private rules: commit, die, prove, mint a pass', async ({ request }) => {
  test.setTimeout(8 * 60_000)
  const rpc = process.env.NEXT_PUBLIC_RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com'
  const CT = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as Address
  const SP = process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address
  const owner = privateKeyToAccount(key('E2E_DP_OWNER_KEY')!)
  const heir = privateKeyToAccount(key('E2E_DP_HEIR1_KEY')!)
  const pub = createPublicClient({ chain: sepolia, transport: http(rpc) })
  const wallet = (account: typeof owner) => createWalletClient({ account, chain: sepolia, transport: http(rpc) })
  const mined = async (hash: Hex) => {
    const r = await pub.waitForTransactionReceipt({ hash, timeout: 180_000 })
    expect(r.status).toBe('success')
    return r
  }

  // 1. Owner: text + voice, anyone, private use. Only the commitment goes on chain.
  const rules: PrivateRules = { scopes: ['text', 'voice'], audience: 1, purpose: 0 }
  const expiry = BigInt(Math.floor(Date.now() / 1000) + 30 * 86400)
  const salt = saltFrom(await owner.signMessage({ message: SALT_MESSAGE }), expiry)
  const commitment = commitRules(rules, salt)
  const mint = await mined(
    await wallet(owner).writeContract({ address: CT, abi: consentTokenAbi, functionName: 'mintPrivate', args: [commitment, expiry, [heir.address], 1n, 60n, [], 0n] })
  )
  const transfer = mint.logs.find((l) => l.address.toLowerCase() === CT.toLowerCase() && l.topics.length === 4)
  const tokenId = BigInt(transfer!.topics[3]!)
  await expect
    .poll(() => pub.readContract({ address: CT, abi: consentTokenAbi, functionName: 'rulesCommitment', args: [tokenId] }), { timeout: 60_000 })
    .toBe(commitment)
  const [scopes] = await pub.readContract({ address: CT, abi: consentTokenAbi, functionName: 'getConsentRules', args: [tokenId] })
  expect(scopes).toEqual([]) // P2: no plaintext rules on chain

  // The rules API refuses an unsigned record (Kavach sealing itself needs a browser wallet session)
  const forged = await request.post('/api/private-rules', {
    data: { tokenId: tokenId.toString(), vaultId: 'Qm' + '1'.repeat(44), iv: 'AAAAAAAAAAAAAAAA', ciphertext: 'AAAA', signature: '0x00', challenge: 'x' },
  })
  expect(forged.status()).toBe(400)

  // 2. Heir declares the death once the heartbeat lapses (wait out lagging nodes)
  await new Promise((r) => setTimeout(r, 65_000))
  await mined(await wallet(heir).writeContract({ address: CT, abi: consentTokenAbi, functionName: 'attestDeath', args: [tokenId], gas: 800_000n }))
  await expect
    .poll(async () => (await pub.readContract({ address: CT, abi: consentTokenAbi, functionName: 'getConsentRules', args: [tokenId] }))[4], { timeout: 60_000 })
    .toBe(1)

  // 3. A request outside the rules (commercial) cannot be proven at all
  await expect(prove(rules, salt, commitment, { scopes: ['text'], audience: 1, purpose: 1 })).rejects.toThrow()

  // 4. A proof for one request is refused on chain for another
  const passExpiry = BigInt(Math.floor(Date.now() / 1000) + 86400)
  const proof = await prove(rules, salt, commitment, { scopes: ['text', 'voice'], audience: 1, purpose: 0 })
  await expect(
    pub.simulateContract({ account: heir, address: SP, abi: summoningPassAbi, functionName: 'proposePassWithProof', args: [tokenId, owner.address, passExpiry, ['text'], 1, 0, proof] })
  ).rejects.toThrow(/InvalidRulesProof/)

  // 5. The matching request mints the pass (threshold 1)
  const receipt = await mined(
    await wallet(heir).writeContract({
      address: SP, abi: summoningPassAbi, functionName: 'proposePassWithProof',
      args: [tokenId, owner.address, passExpiry, ['text', 'voice'], 1, 0, proof], gas: 8_000_000n,
    })
  )
  console.log(`proposePassWithProof on Sepolia: ${receipt.gasUsed} gas`)
  expect(receipt.gasUsed).toBeLessThan(8_000_000n)
  await expect
    .poll(async () => (await pub.readContract({ address: SP, abi: summoningPassAbi, functionName: 'passesOf', args: [tokenId, owner.address] })).length, { timeout: 60_000 })
    .toBe(1)
})
