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

export async function putSealed(ciphertext: Uint8Array, manifest: SealManifest) {
  const p = prefix(manifest.tokenId, manifest.scope)
  await put(`${p}/data.enc`, ciphertext, 'application/octet-stream')
  await put(`${p}/manifest.json`, JSON.stringify(manifest, null, 2), 'application/json')
  return { data: `${p}/data.enc`, manifest: `${p}/manifest.json` }
}

export async function getSealed(
  tokenId: string,
  scope: string
): Promise<{ ciphertext: Uint8Array; manifest: SealManifest } | null> {
  const p = prefix(tokenId, scope)
  const [ciphertext, manifest] = await Promise.all([get(`${p}/data.enc`), get(`${p}/manifest.json`)])
  if (!ciphertext || !manifest) return null
  return { ciphertext, manifest: JSON.parse(new TextDecoder().decode(manifest)) as SealManifest }
}
