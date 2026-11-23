import { S3Client, PutObjectCommand, GetObjectCommand, NoSuchKey } from '@aws-sdk/client-s3'

/**
 * S3 storage for sealed memories. Only AES-256-GCM ciphertext and a manifest are
 * stored; keys live in Lighthouse Kavach and plaintext never reaches the server.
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

let client: S3Client | null = null

function getConfig() {
  const bucket = process.env.AWS_S3_BUCKET
  const region = process.env.AWS_S3_REGION || process.env.AWS_REGION
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY
  const missing = [
    (!bucket || bucket.startsWith('your-')) && 'AWS_S3_BUCKET',
    !region && 'AWS_S3_REGION',
    (!accessKeyId || accessKeyId.startsWith('your-')) && 'AWS_ACCESS_KEY_ID',
    (!secretAccessKey || secretAccessKey.startsWith('your-')) && 'AWS_SECRET_ACCESS_KEY',
  ].filter(Boolean) as string[]
  if (missing.length) throw new VaultNotConfiguredError(missing)
  return { bucket: bucket!, region: region!, accessKeyId: accessKeyId!, secretAccessKey: secretAccessKey! }
}

function s3() {
  const cfg = getConfig()
  client ??= new S3Client({
    region: cfg.region,
    credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
  })
  return { client, bucket: cfg.bucket }
}

const prefix = (tokenId: string, scope: string) => `consent-${tokenId}/scope-${scope.toLowerCase()}`

async function put(key: string, body: Uint8Array | string, contentType: string) {
  const { client, bucket } = s3()
  await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }))
}

async function get(key: string): Promise<Uint8Array | null> {
  const { client, bucket } = s3()
  try {
    const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }))
    return res.Body ? await res.Body.transformToByteArray() : null
  } catch (error) {
    if (error instanceof NoSuchKey) return null
    throw error
  }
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
  return { ciphertext, manifest: JSON.parse(Buffer.from(manifest).toString('utf-8')) as SealManifest }
}
