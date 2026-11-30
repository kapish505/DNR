import { test, expect } from '@playwright/test'
import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import {
  createPublicClient,
  createWalletClient,
  http,
  parseEventLogs,
  encodeAbiParameters,
  zeroAddress,
  zeroHash,
  type Address,
  type Hex,
} from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { sepolia } from 'viem/chains'
import { consentTokenAbi } from '../src/generated/abis'
import { parseFeatures } from '../config/features'

/**
 * Spec 8 (death proof), live on Sepolia with the real Ethereum Attestation Service:
 * heirs alone cannot make DECEASED; a registrar's EAS attestation plus an unchallenged
 * 2-minute window can. Runs only when the deathProof flag is on (bun run test:e2e:flags).
 * Wallets: E2E_DP_OWNER_KEY, E2E_DP_HEIR1_KEY, E2E_DP_HEIR2_KEY, E2E_DP_REGISTRAR_KEY in web/.env.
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

const keys = ['E2E_DP_OWNER_KEY', 'E2E_DP_HEIR1_KEY', 'E2E_DP_HEIR2_KEY', 'E2E_DP_REGISTRAR_KEY'] as const
const ready = keys.every((k) => /^0x[0-9a-fA-F]{64}$/.test(process.env[k] ?? ''))
const flagOn = parseFeatures(process.env.FEATURES ?? process.env.NEXT_PUBLIC_FEATURES).deathProof

// Minimal EAS ABI: attest() and the Attested event (ethereum-attestation-service/eas-contracts)
const easAbi = [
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
  {
    type: 'event',
    name: 'Attested',
    inputs: [
      { name: 'recipient', type: 'address', indexed: true },
      { name: 'attester', type: 'address', indexed: true },
      { name: 'uid', type: 'bytes32', indexed: false },
      { name: 'schemaUID', type: 'bytes32', indexed: true },
    ],
  },
] as const

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop', 'Runs once, not per viewport')
  test.skip(!flagOn, 'deathProof flag is off')
  test.skip(!ready, 'Set the E2E_DP_* wallet keys in web/.env')
})

test('death proof: heirs alone cannot, heirs + registrar + window can', async () => {
  test.setTimeout(12 * 60_000)
  const rpc = process.env.NEXT_PUBLIC_RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com'
  const CT = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as Address
  const pub = createPublicClient({ chain: sepolia, transport: http(rpc) })
  const [owner, heir1, heir2, registrar] = keys.map((k) => privateKeyToAccount(process.env[k] as Hex))
  const wallet = (a: typeof owner) => createWalletClient({ account: a, chain: sepolia, transport: http(rpc) })
  const WINDOW = 120

  // Lagging public RPC nodes: retry sends whose estimate reverts on stale state; fixed gas where it matters
  async function send(a: typeof owner, address: Address, abi: any, functionName: string, args: unknown[], gas?: bigint) {
    let hash: Hex | undefined
    for (let attempt = 1; !hash; attempt++) {
      try {
        hash = await wallet(a).writeContract({ address, abi, functionName, args, gas } as any)
      } catch (error) {
        if (attempt >= 6 || !/reverted/i.test(String(error))) throw error
        await new Promise((r) => setTimeout(r, 6_000))
      }
    }
    const receipt = await pub.waitForTransactionReceipt({ hash, timeout: 180_000 })
    expect(receipt.status, `${functionName} reverted`).toBe('success')
    return receipt
  }
  const read = (functionName: string, args: unknown[]) =>
    pub.readContract({ address: CT, abi: consentTokenAbi, functionName, args } as any) as Promise<any>
  const state = async (id: bigint) => Number((await read('getConsentRules', [id]))[4])

  // 1. Rules with death proof: one registrar, 2-minute challenge window
  const minted = await send(owner, CT, consentTokenAbi, 'mintWithDeathProof', [
    ['text'], 1, 0, BigInt(Math.floor(Date.now() / 1000) + 30 * 86400),
    [heir1.address, heir2.address], 2n, 60n, [registrar.address], BigInt(WINDOW),
  ])
  const tokenId: bigint = (parseEventLogs({ abi: consentTokenAbi, logs: minted.logs, eventName: 'Transfer' })[0] as any).args.tokenId

  const mintedAt = Date.now()

  // 2. Heartbeat missed, both heirs attest: quorum, but still ALIVE.
  // Wait out the 60 s first: a node that has not seen the new token yet reads its last
  // heartbeat as 0 and reports it "missed" at once.
  await new Promise((r) => setTimeout(r, Math.max(0, 62_000 - (Date.now() - mintedAt))))
  await expect.poll(() => read('isHeartbeatMissed', [tokenId]), { timeout: 240_000, intervals: [6_000] }).toBe(true)
  await send(heir1, CT, consentTokenAbi, 'attestDeath', [tokenId], 800_000n)
  await send(heir2, CT, consentTokenAbi, 'attestDeath', [tokenId], 800_000n)
  await expect.poll(async () => Number((await read('getDeathProof', [tokenId]))[3]), { timeout: 60_000, intervals: [3_000] }).toBeGreaterThan(0)
  expect(await state(tokenId)).toBe(0) // ALIVE: heirs alone cannot declare a death

  // Finalising now must fail: no registrar proof yet
  await expect(
    pub.simulateContract({ address: CT, abi: consentTokenAbi, functionName: 'finalizeDeath', args: [tokenId], account: registrar.address })
  ).rejects.toThrow()

  // 3. The registrar attests the death on EAS, naming this contract and token
  const eas = (await read('eas', [])) as Address
  const schema = (await read('deathSchema', [])) as Hex
  const attested = await send(registrar, eas, easAbi, 'attest', [
    {
      schema,
      data: {
        recipient: zeroAddress,
        expirationTime: 0n,
        revocable: true,
        refUID: zeroHash,
        data: encodeAbiParameters([{ type: 'address' }, { type: 'uint256' }], [CT, tokenId]),
        value: 0n,
      },
    },
  ])
  const uid = (parseEventLogs({ abi: easAbi, logs: attested.logs, eventName: 'Attested' })[0] as any).args.uid as Hex
  await send(registrar, CT, consentTokenAbi, 'submitDeathProof', [tokenId, uid], 600_000n)

  // 4. The window has not passed: still refused, still ALIVE
  await expect(
    pub.simulateContract({ address: CT, abi: consentTokenAbi, functionName: 'finalizeDeath', args: [tokenId], account: registrar.address })
  ).rejects.toThrow()

  // 5. After the window (measured on chain), anyone can finalise: DECEASED
  await expect
    .poll(
      () =>
        pub
          .simulateContract({ address: CT, abi: consentTokenAbi, functionName: 'finalizeDeath', args: [tokenId], account: registrar.address })
          .then(() => true, () => false),
      { timeout: 6 * 60_000, intervals: [10_000] }
    )
    .toBe(true)
  await send(registrar, CT, consentTokenAbi, 'finalizeDeath', [tokenId], 800_000n)
  await expect.poll(() => state(tokenId), { timeout: 60_000, intervals: [3_000] }).toBe(1)
})
