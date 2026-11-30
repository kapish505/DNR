import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { encodeWav, wavSeconds } from '@/lib/audio'

/** Specs 10 and 13: WAV encoding, and C2PA signing and checking of AI voice replies */

function loadEnv() {
  const file = join(__dirname, '..', '..', '..', '.env')
  if (!existsSync(file)) return
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2]
  }
}
loadEnv()

const tone = (seconds: number) => Float32Array.from({ length: 16_000 * seconds }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 220 * i) / 16_000))
const about = { passId: '3', consentTokenId: '5', consentToken: '0xct', summoningPass: '0xsp', chainId: 11155111, registry: '0xreg' }
const canSign = !!process.env.C2PA_SIGNER_CERT_CHAIN && !process.env.C2PA_SIGNER_CERT_CHAIN.startsWith('your-')

describe('voice WAV (spec 10)', () => {
  it('encodes 16 kHz mono 16-bit PCM', () => {
    const wav = encodeWav(tone(2))
    expect(String.fromCharCode(...wav.subarray(0, 4))).toBe('RIFF')
    expect(String.fromCharCode(...wav.subarray(8, 12))).toBe('WAVE')
    expect(wav.length).toBe(44 + 2 * 32_000)
    expect(wavSeconds(wav)).toBe(2)
  })
})

describe.skipIf(!canSign)('Content Credentials (spec 13)', async () => {
  const { manifestHashOf, readRecording, signRecording } = await import('@/lib/provenance')

  it('signs a reply as AI-generated, naming the pass and token, trusted under the DNR root', async () => {
    const { signed, manifestHash } = await signRecording(encodeWav(tone(1)), about)
    expect(manifestHashOf(signed)).toBe(manifestHash)
    const check = await readRecording(signed)
    expect(check.state).toBe('Trusted')
    expect(check.aiGenerated).toBe(true)
    expect(check.summoning).toMatchObject({ passId: '3', consentTokenId: '5' })
    expect(check.manifestHash).toBe(manifestHash)
  })

  it('a changed sample breaks the credentials', async () => {
    const { signed } = await signRecording(encodeWav(tone(1)), about)
    const tampered = new Uint8Array(signed)
    tampered[2000] ^= 0xff
    expect((await readRecording(tampered)).state).toBe('Invalid')
  })

  it('an unsigned file has no credentials and no manifest hash', async () => {
    const plain = encodeWav(tone(1))
    expect(manifestHashOf(plain)).toBeNull()
    expect((await readRecording(plain)).state).toBe('none')
  })

  it('each signing gives a new manifest hash', async () => {
    const wav = encodeWav(tone(1))
    const [a, b] = await Promise.all([signRecording(wav, about), signRecording(wav, about)])
    expect(a.manifestHash).not.toBe(b.manifestHash)
  })
})
