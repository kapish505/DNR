import { test, expect } from '@playwright/test'
import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import {
  createPublicClient,
  createWalletClient,
  http,
  parseEventLogs,
  keccak256,
  toHex,
  type Address,
  type Hex,
} from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { sepolia } from 'viem/chains'
import { consentTokenAbi, summoningPassAbi } from '../src/generated/abis'
import { sealMemories, openVault } from '../src/lib/vault/client'

/**
 * The whole demo story, end to end, on the deployed Sepolia contracts:
 * set rules -> seal memories -> heartbeat stops -> heirs attest -> heirs grant a pass
 * -> grantee opens the vault and the persona speaks -> an heir revokes -> silence.
 *
 * Drives the protocol directly (contracts, vault gate, Kavach, séance API) with
 * throwaway testnet wallets, because the UI's email login cannot be automated.
 * Needs E2E_OWNER_KEY, E2E_HEIR1_KEY, E2E_HEIR2_KEY (funded) and E2E_GRANTEE_KEY in web/.env.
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

const keys = ['E2E_OWNER_KEY', 'E2E_HEIR1_KEY', 'E2E_HEIR2_KEY', 'E2E_GRANTEE_KEY'] as const
const ready = keys.every((k) => /^0x[0-9a-fA-F]{64}$/.test(process.env[k] ?? ''))

test.describe.configure({ mode: 'serial' })
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop', 'Runs once, not per viewport')
  test.skip(!ready, 'Set the E2E_* wallet keys in web/.env to run the core flow')
})

test('core flow: rules, death, pass, séance, revoke, silence', async ({ baseURL }) => {
  test.setTimeout(10 * 60_000)
  const base = baseURL!
  const rpc = process.env.NEXT_PUBLIC_RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com'
  const CT = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as Address
  const SP = process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address

  const pub = createPublicClient({ chain: sepolia, transport: http(rpc) })
  const [owner, heir1, heir2, grantee] = keys.map((k) => privateKeyToAccount(process.env[k] as Hex))
  const wallet = (account: typeof owner) => createWalletClient({ account, chain: sepolia, transport: http(rpc) })

  // The final attestation and final approval take a costlier path than a lagging node's estimate prices
  const GAS: Record<string, bigint> = { attestDeath: 800_000n, approvePass: 2_000_000n }

  async function send(account: typeof owner, address: Address, abi: any, functionName: string, args: unknown[]) {
    // Gas estimation can hit a node a block behind and revert on state that is already true:
    // retry a few times before treating it as a real revert
    let hash: Hex | undefined
    for (let attempt = 1; !hash; attempt++) {
      try {
        hash = await wallet(account).writeContract({ address, abi, functionName, args, gas: GAS[functionName] } as any)
      } catch (error) {
        if (attempt >= 6 || !/reverted/i.test(String(error))) throw error
        await new Promise((r) => setTimeout(r, 6_000))
      }
    }
    const receipt = await pub.waitForTransactionReceipt({ hash, timeout: 180_000 })
    expect(receipt.status, `${functionName} reverted`).toBe('success')
    return receipt
  }

  const memories = `The summer we drove to the coast.\nAlways burn the toast a little.\nMarker ${Date.now()}`
  const now = Math.floor(Date.now() / 1000)

  // 1. Rules, while alive: text scope, anyone, private, 2-of-2 heirs, 60 s heartbeat
  const minted = await send(owner, CT, consentTokenAbi, 'mint', [
    ['text'], 1, 0, BigInt(now + 30 * 86400), [heir1.address, heir2.address], 2n, 60n,
  ])
  const transfer = parseEventLogs({ abi: consentTokenAbi, logs: minted.logs, eventName: 'Transfer' })[0] as any
  const tokenId: bigint = transfer.args.tokenId
  const startedAt = Date.now()

  // 2. Seal memories into the vault (key in Kavach, ciphertext via the gate)
  const sealed = await sealMemories({
    baseUrl: base,
    summoningPass: SP,
    tokenId: tokenId.toString(),
    scope: 'text',
    text: memories,
    ownerAddress: owner.address,
    signMessage: (message) => owner.signMessage({ message }),
  })
  expect(sealed.success).toBe(true)

  // A pass cannot exist while the owner lives
  await expect(
    wallet(heir1).writeContract({
      address: SP, abi: summoningPassAbi, functionName: 'proposePass',
      args: [tokenId, grantee.address, BigInt(now + 86400), ['text'], 1, 0],
    } as any)
  ).rejects.toThrow()

  // 3. Heartbeat stops: wait until the chain's own clock passes the 60 s window
  // (block timestamps trail wall time by a block or more)
  const wait = 62_000 - (Date.now() - startedAt)
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  await expect
    .poll(() => pub.readContract({ address: CT, abi: consentTokenAbi, functionName: 'isHeartbeatMissed', args: [tokenId] }), {
      timeout: 180_000,
      intervals: [6_000],
    })
    .toBe(true)

  // 4. Both heirs attest: DECEASED
  await send(heir1, CT, consentTokenAbi, 'attestDeath', [tokenId])
  await send(heir2, CT, consentTokenAbi, 'attestDeath', [tokenId])
  const state = async () =>
    Number(((await pub.readContract({ address: CT, abi: consentTokenAbi, functionName: 'getConsentRules', args: [tokenId] })) as readonly unknown[])[4])
  await expect.poll(state, { timeout: 60_000, intervals: [3_000] }).toBe(1) // DECEASED

  // 5. Heir 1 proposes (counts as one approval), heir 2 approves: the pass is minted
  const proposed = await send(heir1, SP, summoningPassAbi, 'proposePass', [
    tokenId, grantee.address, BigInt(Math.floor(Date.now() / 1000) + 86400), ['text'], 1, 0,
  ])
  const proposalId = (parseEventLogs({ abi: summoningPassAbi, logs: proposed.logs, eventName: 'PassProposed' })[0] as any).args.proposalId
  const approved = await send(heir2, SP, summoningPassAbi, 'approvePass', [proposalId])
  const passId: bigint = (parseEventLogs({ abi: summoningPassAbi, logs: approved.logs, eventName: 'Transfer' })[0] as any).args.tokenId
  // Public RPCs load-balance across nodes that can trail by a block: poll reads that follow a write
  const isValid = () => pub.readContract({ address: SP, abi: summoningPassAbi, functionName: 'isValid', args: [passId] })
  await expect.poll(isValid, { timeout: 60_000, intervals: [3_000] }).toBe(true)

  // 6. The grantee opens the vault and gets exactly what was sealed
  const opened = await openVault({
    baseUrl: base,
    passId: passId.toString(),
    scope: 'text',
    granteeAddress: grantee.address,
    signMessage: (message) => grantee.signMessage({ message }),
  })
  expect(opened).toBe(memories)

  // 7. The persona speaks
  const ts = Math.floor(Date.now() / 1000)
  const granteeSignature = await grantee.signMessage({ message: { raw: keccak256(toHex(`seance-init-${passId}-${ts}`)) } })
  const init = await fetch(`${base}/api/seance/${passId}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ granteeSignature, timestamp: ts }),
  }).then((r) => r.json())
  expect(init.sessionToken, JSON.stringify(init)).toBeTruthy()

  const ask = () =>
    fetch(`${base}/api/seance/${passId}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionToken: init.sessionToken,
        messages: [{ role: 'user', content: [{ text: 'What should I never forget about breakfast?' }] }],
        memories: opened.split('\n'),
      }),
    })
  const reply = await ask()
  const spoken = await reply.text()
  expect(reply.status, `séance chat refused: ${spoken.slice(0, 300)}`).toBe(200)
  const words = spoken
    .split('\n')
    .filter((l) => l.startsWith('data: ') && l !== 'data: [DONE]')
    .map((l) => JSON.parse(l.slice(6)))
  expect(words.some((e) => e.type === 'error'), spoken.slice(0, 300)).toBe(false)
  expect(words.filter((e) => e.type === 'text').map((e) => e.text).join('').length).toBeGreaterThan(10)

  // 8. One heir revokes
  await send(heir1, SP, summoningPassAbi, 'revokePass', [passId])
  await expect.poll(isValid, { timeout: 60_000, intervals: [3_000] }).toBe(false)

  // 9. Silence: the persona refuses and the vault stays shut. The guarantee is "within about one
  // block plus the 2 s re-check", not "the same millisecond": the server cannot see a revoke before
  // its RPC providers have the block (the séance page also cuts off as soon as its browser sees the event)
  await expect
    .poll(
      async () => {
        const after = await ask()
        const body = await after.text()
        return after.status === 403 || body.includes('"type":"revoked"')
      },
      { timeout: 45_000, intervals: [3_000] }
    )
    .toBe(true)
  await expect(
    openVault({
      baseUrl: base, passId: passId.toString(), scope: 'text', granteeAddress: grantee.address,
      signMessage: (message) => grantee.signMessage({ message }),
    })
  ).rejects.toThrow()
})
