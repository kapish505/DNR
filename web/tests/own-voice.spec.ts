import { test, expect } from '@playwright/test'
import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { createPublicClient, createWalletClient, http, keccak256, parseEventLogs, toHex, type Address, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { sepolia } from 'viem/chains'
import { consentTokenAbi, summoningPassAbi, dnrRegistryAbi } from '../src/generated/abis'
import { sealMemories, openVaultBytes } from '../src/lib/vault/client'
import { base64ToBytes } from '../src/lib/vault/crypto'
import { parseFeatures } from '../config/features'

/**
 * Specs 10, 12 and 13, live on Sepolia with the real voice model:
 *  - the owner seals a voice sample (a synthetic "say" voice, tests/fixtures/voice-sample.wav);
 *    with ipfsStorage on it is pinned to IPFS and the owner points DnrRegistry at the vault index
 *  - after the death and a pass with the voice scope, a reply is spoken in that voice by Chatterbox,
 *    signed with C2PA and its manifest hash recorded on chain
 *  - the public check confirms it; after a revoke, no new voice is made and the old recording still verifies
 * Runs with ownVoice and provenance on. Wallets: E2E_VOICE_OWNER_KEY, E2E_VOICE_HEIR_KEY (funded), E2E_GRANTEE_KEY.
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

const flags = parseFeatures(process.env.FEATURES ?? process.env.NEXT_PUBLIC_FEATURES)
const key = (k: string) => (/^0x[0-9a-fA-F]{64}$/.test(process.env[k] ?? '') ? (process.env[k] as Hex) : null)

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop', 'Runs once, not per viewport')
  test.skip(!flags.ownVoice || !flags.provenance, 'ownVoice and provenance flags are off')
  test.skip(!key('E2E_VOICE_OWNER_KEY') || !key('E2E_VOICE_HEIR_KEY') || !key('E2E_GRANTEE_KEY'), 'Set E2E_VOICE_OWNER_KEY, E2E_VOICE_HEIR_KEY, E2E_GRANTEE_KEY')
})

test('own voice: sealed sample, cloned reply, signed and recorded, revocable', async ({ baseURL }) => {
  test.setTimeout(12 * 60_000)
  const base = baseURL!
  const rpc = process.env.NEXT_PUBLIC_RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com'
  const CT = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as Address
  const SP = process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address
  const REG = process.env.NEXT_PUBLIC_DNR_REGISTRY as Address
  const owner = privateKeyToAccount(key('E2E_VOICE_OWNER_KEY')!)
  const heir = privateKeyToAccount(key('E2E_VOICE_HEIR_KEY')!)
  const grantee = privateKeyToAccount(key('E2E_GRANTEE_KEY')!)
  const pub = createPublicClient({ chain: sepolia, transport: http(rpc) })
  const send = async (account: typeof owner, address: Address, abi: any, functionName: string, args: unknown[], gas?: bigint) => {
    const hash = await createWalletClient({ account, chain: sepolia, transport: http(rpc) }).writeContract({ address, abi, functionName, args, gas } as any)
    const r = await pub.waitForTransactionReceipt({ hash, timeout: 180_000 })
    expect(r.status, `${functionName} reverted`).toBe('success')
    return r
  }

  // 1. Owner: voice allowed for anyone, private use
  const minted = await send(owner, CT, consentTokenAbi, 'mint', [['text', 'voice'], 1, 0, BigInt(Math.floor(Date.now() / 1000) + 30 * 86400), [heir.address], 1n, 60n])
  const tokenId = (parseEventLogs({ abi: consentTokenAbi, logs: minted.logs, eventName: 'Transfer' })[0] as any).args.tokenId as bigint
  const startedAt = Date.now()

  // 2. Seal the voice sample; with IPFS on, point the chain at the new vault index
  const sample = new Uint8Array(readFileSync(join(__dirname, 'fixtures', 'voice-sample.wav')))
  const sealed = await sealMemories({
    baseUrl: base, summoningPass: SP, tokenId: tokenId.toString(), scope: 'voice', bytes: sample, filename: 'voice.wav',
    ownerAddress: owner.address, signMessage: (message) => owner.signMessage({ message }),
  })
  expect(sealed.success).toBe(true)
  if (flags.ipfsStorage) {
    expect(sealed.indexCid, 'IPFS index CID').toBeTruthy()
    await send(owner, REG, dnrRegistryAbi, 'setVaultIndex', [tokenId, sealed.indexCid], 800_000n)
    await expect.poll(() => pub.readContract({ address: REG, abi: dnrRegistryAbi, functionName: 'vaultIndex', args: [tokenId] }), { timeout: 60_000 }).toBe(sealed.indexCid)
    // The index on IPFS lists the voice sample
    const index = await fetch(`https://gateway.pinata.cloud/ipfs/${sealed.indexCid}`).then((r) => r.json())
    expect(index.entries['memory:voice'].hash).toBe(sealed.sha256)
  }

  // 3. Death (wait out the heartbeat; lagging nodes read a fresh token as missed), then a pass with the voice scope
  const wait = 65_000 - (Date.now() - startedAt)
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  await send(heir, CT, consentTokenAbi, 'attestDeath', [tokenId], 800_000n)
  await expect.poll(async () => ((await pub.readContract({ address: CT, abi: consentTokenAbi, functionName: 'getConsentRules', args: [tokenId] })) as any)[4], { timeout: 60_000 }).toBe(1)
  const proposed = await send(heir, SP, summoningPassAbi, 'proposePass', [tokenId, grantee.address, BigInt(Math.floor(Date.now() / 1000) + 86400), ['voice'], 1, 0], 4_000_000n)
  const passId = (parseEventLogs({ abi: summoningPassAbi, logs: proposed.logs, eventName: 'PassMinted' })[0] as any).args.passId as bigint
  await expect.poll(() => pub.readContract({ address: SP, abi: summoningPassAbi, functionName: 'isValid', args: [passId] }), { timeout: 60_000 }).toBe(true)

  // 4. Grantee: open the voice sample from the vault, start a séance session
  const opened = await openVaultBytes({ baseUrl: base, passId: passId.toString(), scope: 'voice', granteeAddress: grantee.address, signMessage: (message) => grantee.signMessage({ message }) })
  expect(Array.from(opened.subarray(0, 4))).toEqual(Array.from(sample.subarray(0, 4)))
  expect(opened.length).toBe(sample.length)
  const ts = Math.floor(Date.now() / 1000)
  const granteeSignature = await grantee.signMessage({ message: { raw: keccak256(toHex(`seance-init-${passId}-${ts}`)) } })
  const { sessionToken } = await fetch(`${base}/api/seance/${passId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ granteeSignature, timestamp: ts }) }).then((r) => r.json())
  expect(sessionToken).toBeTruthy()

  // 5. A reply in the owner's voice (the free model can be busy: retry a few times)
  const speak = () =>
    fetch(`${base}/api/voice/${passId}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionToken, text: 'It is good to hear from you again.', sample: Buffer.from(opened).toString('base64') }),
    })
  let reply: any = null
  for (let attempt = 0; attempt < 4 && !reply; attempt++) {
    const res = await speak()
    const out = await res.json()
    if (res.ok) reply = out
    else if (out.error !== 'voice_busy') throw new Error(`voice failed: ${res.status} ${JSON.stringify(out)}`)
    else await new Promise((r) => setTimeout(r, 15_000))
  }
  expect(reply, 'the voice model stayed busy').toBeTruthy()
  const audio = base64ToBytes(reply.audio)
  expect(String.fromCharCode(...audio.subarray(0, 4))).toBe('RIFF')
  const recorded = await pub.waitForTransactionReceipt({ hash: reply.recordTx, timeout: 180_000 })
  console.log(`recordRecording on Sepolia: ${recorded.gasUsed} gas`)
  expect(recorded.status, 'recordRecording reverted').toBe('success')

  // 6. The public check: Content Credentials trusted, AI-generated, recorded under this pass
  const check = async (bytes: Uint8Array) => (await fetch(`${base}/api/provenance/verify`, { method: 'POST', body: Buffer.from(bytes) })).json()
  await expect.poll(async () => (await check(audio)).verified, { timeout: 60_000, intervals: [5_000] }).toBe(true)
  const verdict = await check(audio)
  expect(verdict).toMatchObject({ state: 'Trusted', aiGenerated: true, onchainPassId: passId.toString(), passValidNow: true })
  const tampered = new Uint8Array(audio)
  tampered[3000] ^= 0xff
  expect((await check(tampered)).verified).toBe(false)

  // 7. Revoke: no new voice; the old recording still verifies, and says the pass has ended
  await send(heir, SP, summoningPassAbi, 'revokePass', [passId])
  await expect.poll(async () => (await speak()).status, { timeout: 60_000, intervals: [3_000] }).toBe(403)
  await expect.poll(async () => (await check(audio)).passValidNow, { timeout: 60_000, intervals: [3_000] }).toBe(false)
  expect((await check(audio)).verified).toBe(true)
})
