/**
 * Spec 10, browser: record the owner's voice and turn it into a small WAV (16 kHz, mono, 16-bit PCM),
 * the format the voice model reads and C2PA can sign. encodeWav is pure, so it is unit tested.
 */

export const VOICE_SAMPLE_RATE = 16_000

/** The sentence the owner reads aloud. The recording is both their voice sample and their spoken consent. */
export const CONSENT_SENTENCE =
  'This is my own voice. I agree that it may be recreated after my death, only for people my heirs approve, and only under the rules I set.'

export function encodeWav(samples: Float32Array, sampleRate = VOICE_SAMPLE_RATE): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const view = new DataView(bytes.buffer)
  const text = (offset: number, s: string) => [...s].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true) // PCM chunk size
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true) // byte rate
  view.setUint16(32, 2, true) // block align
  view.setUint16(34, 16, true) // bits per sample
  text(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true)
  }
  return bytes
}

/** Seconds of audio in a 16-bit mono WAV made by encodeWav */
export function wavSeconds(wav: Uint8Array): number {
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength)
  return view.getUint32(40, true) / 2 / view.getUint32(24, true)
}

/** Decode whatever MediaRecorder produced and resample it to 16 kHz mono */
export async function toVoiceWav(recording: Blob): Promise<Uint8Array> {
  const decoded = await new AudioContext().decodeAudioData(await recording.arrayBuffer())
  const length = Math.ceil(decoded.duration * VOICE_SAMPLE_RATE)
  const offline = new OfflineAudioContext(1, length, VOICE_SAMPLE_RATE)
  const source = offline.createBufferSource()
  source.buffer = decoded
  source.connect(offline.destination)
  source.start()
  const rendered = await offline.startRendering()
  return encodeWav(rendered.getChannelData(0), VOICE_SAMPLE_RATE)
}

/** Start recording from the microphone; call the returned stop() to get the WAV */
export async function startRecording(): Promise<{ stop: () => Promise<Uint8Array> }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
  const recorder = new MediaRecorder(stream)
  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  recorder.start()
  return {
    stop: () =>
      new Promise((resolve, reject) => {
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop())
          toVoiceWav(new Blob(chunks, { type: recorder.mimeType })).then(resolve, reject)
        }
        recorder.stop()
      }),
  }
}
