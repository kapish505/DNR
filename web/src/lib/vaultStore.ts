import { isOn } from '@config/features'
import { fetchCid, ipfsConfigured, pin } from '@/lib/ipfs'
import { addToIndex, readIndexEntry, type IndexCache } from '@/lib/vaultIndex'
import { sha256Hex } from '@/lib/vault/crypto'

/**
 * Storage for sealed memories: Supabase Storage (free tier, no card), over its
 * REST API with plain fetch. Only AES-256-GCM ciphertext and a manifest are
 * stored; keys live in Lighthouse Kavach and plaintext never reaches the server.
 *
 * Settings (server only):
 *   SUPABASE_URL          https://<project>.supabase.co
 *   SUPABASE_SECRET_KEY   secret key (sb_secret_…) or legacy service_role key
 *   SUPABASE_BUCKET       a private bucket, e.g. "vault"
 *
 * Layout:
 *   consent-{tokenId}/scope-{scope}/data.enc       ciphertext
 *   consent-{tokenId}/scope-{scope}/manifest.json  vault id, IV, hashes, seal signature
 */

export interface SealManifest {
  tokenId: string
  scope: string
  vaultId: string
  iv: string // base64
  filename: string
  sha256: string // of the ciphertext
  size: number
  sealedAt: number
  sealedBy: string
  challenge: string
  signature: string
}

export class VaultNotConfiguredError extends Error {
  constructor(missing: string[]) {
    super(`Vault storage not configured: set ${missing.join(', ')}`)
  }
}

const isSet = (v?: string) => !!v && !v.startsWith('your-')

function getConfig() {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  const bucket = process.env.SUPABASE_BUCKET
  const missing = [
    !isSet(url) && 'SUPABASE_URL',
    !isSet(key) && 'SUPABASE_SECRET_KEY',
    !isSet(bucket) && 'SUPABASE_BUCKET',
  ].filter(Boolean) as string[]
  if (missing.length) throw new VaultNotConfiguredError(missing)
  return { url: url!.replace(/\/$/, ''), key: key!, bucket: bucket! }
}

/** New secret keys go in `apikey` only; legacy service_role JWTs also go in Authorization. */
function authHeaders(key: string): Record<string, string> {
  return key.startsWith('sb_') ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` }
}

const prefix = (tokenId: string, scope: string) => `consent-${tokenId}/scope-${scope.toLowerCase()}`

async function put(path: string, body: Uint8Array | string, contentType: string) {
  const { url, key, bucket } = getConfig()
  const res = await fetch(`${url}/storage/v1/object/${bucket}/${path}`, {
    method: 'POST',
    headers: { ...authHeaders(key), 'Content-Type': contentType, 'x-upsert': 'true' },
    body: typeof body === 'string' ? body : new Uint8Array(body),
  })
  if (!res.ok) {
    throw new Error(`Supabase upload failed (${res.status}): ${(await res.text()).slice(0, 200)}`)
  }
}

async function get(path: string): Promise<Uint8Array | null> {
  const { url, key, bucket } = getConfig()
  const res = await fetch(`${url}/storage/v1/object/authenticated/${bucket}/${path}`, {
    headers: authHeaders(key),
    cache: 'no-store',
  })
  if (res.ok) return new Uint8Array(await res.arrayBuffer())
  const text = await res.text().catch(() => '')
  // Supabase reports a missing object as 404, or as 400 with "not_found" in the body
  if (res.status === 404 || /not.?found/i.test(text)) return null
  throw new Error(`Supabase download failed (${res.status}): ${text.slice(0, 200)}`)
}

// ---- Spec 12 (ipfsStorage flag): IPFS is the store, Supabase only a cache ----

const ipfsOn = () => isOn('ipfsStorage') && ipfsConfigured()

/** Cache writes and reads never fail a request when IPFS holds the data */
async function cachePut(path: string, body: Uint8Array | string, contentType: string) {
  try {
    await put(path, body, contentType)
  } catch (e) {
    if (!ipfsOn()) throw e
  }
}
async function cacheGet(path: string): Promise<Uint8Array | null> {
  try {
    return await get(path)
  } catch (e) {
    if (!ipfsOn()) throw e
    return null
  }
}

const indexCache: IndexCache = {
  async get(tokenId) {
    const bytes = await cacheGet(`consent-${tokenId}/index.json`)
    return bytes ? JSON.parse(new TextDecoder().decode(bytes)) : null
  },
  async put(tokenId, value) {
    await cachePut(`consent-${tokenId}/index.json`, JSON.stringify(value), 'application/json')
  },
}

export async function putSealed(ciphertext: Uint8Array, manifest: SealManifest): Promise<{ data: string; manifest: string; indexCid?: string }> {
  const p = prefix(manifest.tokenId, manifest.scope)
  const manifestJson = JSON.stringify(manifest, null, 2)
  let indexCid: string | undefined
  if (ipfsOn()) {
    const [dataCid, manifestCid] = await Promise.all([
      pin(ciphertext, `dnr-${manifest.tokenId}-${manifest.scope}.enc`),
      pin(manifestJson, `dnr-${manifest.tokenId}-${manifest.scope}.manifest.json`, 'application/json'),
    ])
    indexCid = await addToIndex(manifest.tokenId, `memory:${manifest.scope.toLowerCase()}`, { cid: dataCid, manifest: manifestCid, hash: manifest.sha256, at: manifest.sealedAt }, indexCache)
  }
  await cachePut(`${p}/data.enc`, ciphertext, 'application/octet-stream')
  await cachePut(`${p}/manifest.json`, manifestJson, 'application/json')
  return { data: `${p}/data.enc`, manifest: `${p}/manifest.json`, indexCid }
}

/**
 * Checks a sealed item read back from IPFS: the ciphertext matches its manifest, and the manifest
 * carries the seal signature of the token's original owner (so a gateway cannot swap in anything else).
 */
export type SealCheck = (manifest: SealManifest, ciphertext: Uint8Array) => Promise<boolean>

export async function getSealed(
  tokenId: string,
  scope: string,
  check?: SealCheck
): Promise<{ ciphertext: Uint8Array; manifest: SealManifest } | null> {
  const p = prefix(tokenId, scope)
  const [ciphertext, manifest] = await Promise.all([cacheGet(`${p}/data.enc`), cacheGet(`${p}/manifest.json`)])
  if (ciphertext && manifest) return { ciphertext, manifest: JSON.parse(new TextDecoder().decode(manifest)) as SealManifest }
  if (!ipfsOn()) return null

  // Cache miss (or a wiped cache): the index the chain points at
  const entry = await readIndexEntry(tokenId, `memory:${scope.toLowerCase()}`, indexCache)
  if (!entry?.manifest) return null
  const [data, manifestBytes] = await Promise.all([fetchCid(entry.cid), fetchCid(entry.manifest)])
  const m = JSON.parse(new TextDecoder().decode(manifestBytes)) as SealManifest
  if (m.tokenId !== tokenId || m.scope.toLowerCase() !== scope.toLowerCase()) return null
  if ((await sha256Hex(data)) !== m.sha256) return null
  if (check && !(await check(m, data))) return null
  // Refill the cache
  await cachePut(`${p}/data.enc`, data, 'application/octet-stream')
  await cachePut(`${p}/manifest.json`, JSON.stringify(m, null, 2), 'application/json')
  return { ciphertext: data, manifest: m }
}

/**
 * Small JSON documents (post-quantum bundles, sealed private rules), addressed by path. With IPFS on,
 * also pinned and listed in the token's vault index under `ipfs.key`; returns the new index CID.
 */
export async function putJson(path: string, value: unknown, ipfs?: { tokenId: string; key: string; hash?: string }): Promise<string | undefined> {
  const body = JSON.stringify(value)
  let indexCid: string | undefined
  if (ipfs && ipfsOn()) {
    const cid = await pin(body, path.replace(/\//g, '-'), 'application/json')
    indexCid = await addToIndex(ipfs.tokenId, ipfs.key, { cid, hash: ipfs.hash, at: Math.floor(Date.now() / 1000) }, indexCache)
  }
  await cachePut(path, body, 'application/json')
  return indexCid
}

export async function getJson<T>(path: string, ipfs?: { tokenId: string; key: string; hash?: string }): Promise<T | null> {
  const bytes = await cacheGet(path)
  if (bytes) return JSON.parse(new TextDecoder().decode(bytes)) as T
  if (!ipfs || !ipfsOn()) return null
  const entry = await readIndexEntry(ipfs.tokenId, ipfs.key, indexCache)
  if (!entry || (ipfs.hash && entry.hash?.toLowerCase() !== ipfs.hash.toLowerCase())) return null
  const fetched = await fetchCid(entry.cid)
  await cachePut(path, fetched, 'application/json')
  return JSON.parse(new TextDecoder().decode(fetched)) as T
}
