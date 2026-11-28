/**
 * Spec 10, server only: speak a reply in the owner's own voice with Chatterbox (Resemble AI, MIT
 * licence), an open-source zero-shot model, through its Hugging Face Space and @gradio/client.
 *
 * Zero-shot means no voice model is created: each call sends the reference sample with the text and
 * gets audio back. So there is never a "clone" to delete. The sample is decrypted by the grantee's
 * browser from the vault, sent per reply, held in memory only, and never stored by DNR.
 *
 * The Space (VOICE_CLONE_SPACE, default ResembleAI/Chatterbox) is a third party: it receives the
 * sample for the duration of the call. Duplicate the Space to your own account to keep that in-house.
 * HF_TOKEN (optional) raises the free GPU quota.
 */

export class VoiceBusyError extends Error {}

const space = () => process.env.VOICE_CLONE_SPACE || 'ResembleAI/Chatterbox'
const token = () => {
  const t = process.env.HF_TOKEN
  return t && t.startsWith('hf_') ? (t as `hf_${string}`) : undefined
}

export const MAX_REPLY_CHARS = 300

export async function speakInVoice(text: string, sampleWav: Uint8Array, timeoutMs = 50_000): Promise<Uint8Array> {
  const { Client } = await import('@gradio/client')
  const run = async () => {
    const client = await Client.connect(space(), token() ? { token: token() } : undefined)
    const result = await client.predict('/generate_tts_audio', {
      text_input: text.slice(0, MAX_REPLY_CHARS),
      audio_prompt_path_input: new Blob([new Uint8Array(sampleWav)], { type: 'audio/wav' }),
      exaggeration_input: 0.5,
      temperature_input: 0.8,
      seed_num_input: 0,
      cfgw_input: 0.5,
      vad_trim_input: false,
    })
    const file = (result.data as Array<{ url?: string }>)[0]
    if (!file?.url) throw new VoiceBusyError('The voice model returned no audio')
    const res = await fetch(file.url, { headers: token() ? { Authorization: `Bearer ${token()}` } : undefined })
    if (!res.ok) throw new VoiceBusyError(`The voice model's audio could not be fetched (${res.status})`)
    return new Uint8Array(await res.arrayBuffer())
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      run(),
      new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new VoiceBusyError('The voice model is busy')), timeoutMs))),
    ])
  } catch (e) {
    if (e instanceof VoiceBusyError) throw e
    // Quota exhausted, queue full, Space asleep: all mean "try later" to the caller
    throw new VoiceBusyError(e instanceof Error ? e.message : String(e))
  } finally {
    clearTimeout(timer)
  }
}
