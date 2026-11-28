import { buildVaultCondition, VAULT_AGGREGATOR, type KavachCondition } from './condition'

/**
 * Lighthouse Kavach key custody. The vault key is split into 5 shards held by
 * Kavach; any 3 recover it, and Kavach releases shards only after checking the
 * on-chain condition for the signer. Note: all shard endpoints are served by
 * Lighthouse (encryption.lighthouse.storage), so Lighthouse is the trusted custodian.
 */

export type SignMessage = (message: string) => Promise<string>

type KavachModule = typeof import('@lighthouse-web3/kavach')
let kavachModule: Promise<KavachModule> | null = null
// Loaded on demand: the SDK pulls in a WASM BLS library
const loadKavach = () => (kavachModule ??= import('@lighthouse-web3/kavach'))

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

/** Kavach keys its records by a CID-shaped id; a random one is fine (no file upload). */
export function newVaultId(): string {
  const rand = globalThis.crypto.getRandomValues(new Uint8Array(44))
  return 'Qm' + Array.from(rand, (b) => BASE58[b % 58]).join('')
}

export const VAULT_ID_PATTERN = /^Qm[1-9A-HJ-NP-Za-km-z]{44}$/

async function kavachAuth(address: string, signMessage: SignMessage): Promise<string> {
  const kavach = await loadKavach()
  const { message, error } = await kavach.getAuthMessage(address)
  if (error || !message) throw new Error('Kavach auth message unavailable')
  return signMessage(message)
}

/**
 * Create a vault key and hand its shards to Kavach under the pass condition,
 * with no owner (ACCESS_CONDITIONS mode). Returns the key for local encryption.
 */
export async function sealKey(params: {
  ownerAddress: string
  signMessage: SignMessage
  summoningPass: string
  consentTokenId: string
  scope: string
}): Promise<{ vaultId: string; masterKey: string }> {
  return sealKeyUnder({
    ownerAddress: params.ownerAddress,
    signMessage: params.signMessage,
    condition: buildVaultCondition(params.summoningPass, params.consentTokenId, params.scope),
  })
}

/** Create a key and hand its shards to Kavach under one condition, with no owner */
export async function sealKeyUnder(params: {
  ownerAddress: string
  signMessage: SignMessage
  condition: KavachCondition
}): Promise<{ vaultId: string; masterKey: string }> {
  const kavach = await loadKavach()
  const { masterKey, keyShards } = await kavach.generate()
  if (!masterKey || keyShards.length !== 5) throw new Error('Kavach key generation failed')

  const vaultId = newVaultId()
  const result = await kavach.accessControl(
    params.ownerAddress,
    vaultId,
    await kavachAuth(params.ownerAddress, params.signMessage),
    [params.condition],
    VAULT_AGGREGATOR,
    'evm',
    keyShards,
    'ACCESS_CONDITIONS'
  )
  if (!result.isSuccess) {
    throw new Error(`Kavach refused the vault: ${JSON.stringify(result.error)}`)
  }
  return { vaultId, masterKey }
}

/** Recover a vault key as `requester`. Kavach checks hasValidPass for that address first. */
export async function unsealKey(params: {
  requester: string
  signMessage: SignMessage
  vaultId: string
}): Promise<string> {
  const kavach = await loadKavach()
  const { shards, error } = await kavach.recoverShards(
    params.requester,
    params.vaultId,
    await kavachAuth(params.requester, params.signMessage),
    3
  )
  if (error || !shards?.length) {
    throw new VaultAccessDeniedError(
      typeof error === 'string' ? error : 'Kavach denied access: no valid pass for this scope'
    )
  }
  const { masterKey, error: keyError } = await kavach.recoverKey(shards)
  if (keyError || !masterKey) throw new VaultAccessDeniedError('Kavach returned unusable key shards')
  return masterKey
}

/** The rule Kavach stored for a vault, read back so the server can verify it. */
export async function getStoredConditions(vaultId: string) {
  const kavach = await loadKavach()
  const res = (await kavach.getAccessCondition(vaultId)) as { data?: any }
  return res?.data
}

export class VaultAccessDeniedError extends Error {}
