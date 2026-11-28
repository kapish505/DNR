/**
 * Spec 12: IPFS through Pinata (pinning) and HTTP gateways (reading). Server only: PINATA_JWT is a secret.
 * Pinning uses Pinata's v3 upload API (docs.pinata.cloud/files/uploading-files): multipart POST to
 * uploads.pinata.cloud/v3/files with network=public. Reading tries PINATA_GATEWAY (a dedicated gateway),
 * then Pinata's public gateway, then other public gateways.
 *
 * Content from a gateway is not trusted on its own: every caller checks what it reads (a ciphertext
 * against the sha256 in its manifest, a manifest against the owner's seal signature).
 */

export class IpfsNotConfiguredError extends Error {
  constructor() {
    super('IPFS storage not configured: set PINATA_JWT')
  }
}

const jwt = () => {
  const v = process.env.PINATA_JWT
  if (!v || v.startsWith('your-')) throw new IpfsNotConfiguredError()
  return v
}

export const ipfsConfigured = () => {
  const v = process.env.PINATA_JWT
  return !!v && !v.startsWith('your-')
}

export const CID_PATTERN = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{20,})$/

/** Pin bytes to public IPFS; returns the CID */
export async function pin(bytes: Uint8Array | string, name: string, contentType = 'application/octet-stream'): Promise<string> {
  const form = new FormData()
  form.append('network', 'public')
  form.append('name', name)
  form.append('file', new Blob([typeof bytes === 'string' ? bytes : new Uint8Array(bytes)], { type: contentType }), name)
  let lastError = ''
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 1_500 * attempt))
    const res = await fetch('https://uploads.pinata.cloud/v3/files', {
      method: 'POST',
      headers: { Authorization: `Bearer ${jwt()}` },
      body: form,
    })
    const out = (await res.json().catch(() => null)) as { data?: { cid?: string } } | null
    if (res.ok && out?.data?.cid && CID_PATTERN.test(out.data.cid)) return out.data.cid
    lastError = `${res.status} ${JSON.stringify(out).slice(0, 200)}`
    if (res.status < 500 && res.status !== 429) break
  }
  throw new Error(`Pinata upload failed: ${lastError}`)
}

export const pinJson = (value: unknown, name: string) => pin(JSON.stringify(value), name, 'application/json')

function gateways(): string[] {
  const dedicated = process.env.PINATA_GATEWAY?.trim()
  return [
    ...(dedicated ? [`https://${dedicated.replace(/^https?:\/\//, '').replace(/\/$/, '')}/ipfs`] : []),
    'https://gateway.pinata.cloud/ipfs',
    'https://ipfs.io/ipfs',
    'https://dweb.link/ipfs',
  ]
}

/** Read a CID through the first gateway that answers */
export async function fetchCid(cid: string, timeoutMs = 20_000): Promise<Uint8Array> {
  if (!CID_PATTERN.test(cid)) throw new Error('Not a CID')
  const errors: string[] = []
  for (const base of gateways()) {
    try {
      const res = await fetch(`${base}/${cid}`, { signal: AbortSignal.timeout(timeoutMs), cache: 'no-store' })
      if (res.ok) return new Uint8Array(await res.arrayBuffer())
      errors.push(`${new URL(base).host} ${res.status}`)
    } catch (e) {
      errors.push(`${new URL(base).host} ${e instanceof Error ? e.name : 'error'}`)
    }
  }
  throw new Error(`No IPFS gateway returned ${cid} (${errors.join(', ')})`)
}

export async function fetchJson<T>(cid: string): Promise<T> {
  return JSON.parse(new TextDecoder().decode(await fetchCid(cid))) as T
}
