/**
 * AES-256-GCM with WebCrypto, so the same code runs in the browser, Node 20+
 * and the MCP server. The 32-byte key is the Kavach master key (64 hex chars).
 */

const subtle = () => globalThis.crypto.subtle

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex
  if (!/^[0-9a-fA-F]*$/.test(clean) || clean.length % 2 !== 0) throw new Error('invalid hex')
  const out = new Uint8Array(clean.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16)
  return out
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

export function base64ToBytes(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

async function importKey(masterKeyHex: string) {
  const raw = hexToBytes(masterKeyHex)
  if (raw.length !== 32) throw new Error('vault key must be 32 bytes')
  return subtle().importKey('raw', new Uint8Array(raw), 'AES-GCM', false, ['encrypt', 'decrypt'])
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  return bytesToHex(new Uint8Array(await subtle().digest('SHA-256', new Uint8Array(bytes))))
}

export async function encryptBytes(masterKeyHex: string, plaintext: Uint8Array) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
  const key = await importKey(masterKeyHex)
  const ciphertext = new Uint8Array(
    await subtle().encrypt({ name: 'AES-GCM', iv }, key, new Uint8Array(plaintext))
  )
  return { iv, ciphertext }
}

export async function decryptBytes(masterKeyHex: string, iv: Uint8Array, ciphertext: Uint8Array) {
  const key = await importKey(masterKeyHex)
  return new Uint8Array(
    await subtle().decrypt({ name: 'AES-GCM', iv: new Uint8Array(iv) }, key, new Uint8Array(ciphertext))
  )
}
