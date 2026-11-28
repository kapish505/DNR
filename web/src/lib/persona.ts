/**
 * The persona's language model: Google Gemini over its REST streaming API
 * (free API key from aistudio.google.com; no SDK). Swap providers here only.
 *
 *   GEMINI_API_KEY  required
 *   GEMINI_MODEL    optional, defaults to DEFAULT_MODEL
 */

// Aliases, so a model retirement on Google's side never breaks the séance.
// Flash-Lite by default: no hidden reasoning tokens eating the output budget, fast, and a far
// larger free daily quota (the full Flash model allowed 20 requests a day on the free tier).
const DEFAULT_MODEL = 'gemini-flash-lite-latest'
const API = 'https://generativelanguage.googleapis.com/v1beta/models'

export interface Turn {
  role: 'user' | 'assistant'
  text: string
}

export class PersonaNotConfiguredError extends Error {
  constructor() {
    super('Set GEMINI_API_KEY (free from aistudio.google.com) to summon the persona')
  }
}

export function personaConfigured() {
  const key = process.env.GEMINI_API_KEY
  return !!key && !key.startsWith('your-')
}

const FALLBACK_MODEL = 'gemini-flash-latest'
// Overload and rate-limit answers are usually brief: worth a short retry, then a lighter model
const RETRYABLE = new Set([429, 500, 502, 503, 504])
const RETRY_DELAYS_MS = [0, 1500]
const FIRST_BYTE_TIMEOUT_MS = 20_000

/** Open the stream, retrying overloaded models and falling back to a lighter one before any text is sent. */
async function openStream(system: string, turns: Turn[]): Promise<Response> {
  const primary = process.env.GEMINI_MODEL || DEFAULT_MODEL
  const models = [primary, process.env.GEMINI_FALLBACK_MODEL || FALLBACK_MODEL].filter((m, i, all) => all.indexOf(m) === i)
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: turns.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.text }] })),
    generationConfig: { maxOutputTokens: 1000, temperature: 0.7 },
  })

  let last = ''
  for (const model of models) {
    for (const delay of RETRY_DELAYS_MS) {
      if (delay) await new Promise((r) => setTimeout(r, delay))
      // A stalled model must not freeze the séance: give each attempt a deadline to start answering
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), FIRST_BYTE_TIMEOUT_MS)
      let res: Response
      try {
        res = await fetch(`${API}/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
          body,
          signal: controller.signal,
        })
      } catch (error) {
        clearTimeout(timer)
        last = `Gemini did not start answering within ${FIRST_BYTE_TIMEOUT_MS / 1000}s on ${model}`
        continue
      }
      clearTimeout(timer) // headers arrived: the stream itself may run as long as it needs
      if (res.ok && res.body) return res
      const detail = await res.text().catch(() => '')
      last = `Gemini request failed (${res.status}) on ${model}: ${detail.slice(0, 200)}`
      if (!RETRYABLE.has(res.status)) throw new Error(last)
    }
  }
  throw new Error(last)
}

/** Stream the persona's reply as text chunks. */
export async function* streamPersona(system: string, turns: Turn[]): AsyncGenerator<string> {
  if (!personaConfigured()) throw new PersonaNotConfiguredError()
  const res = await openStream(system, turns)

  let spoke = false
  const reader = res.body!.getReader() // openStream only returns responses with a body
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let newline: number
    while ((newline = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, newline).trim()
      buffer = buffer.slice(newline + 1)
      if (!line.startsWith('data:')) continue
      const payload = line.slice(5).trim()
      if (!payload) continue
      try {
        const event = JSON.parse(payload)
        const parts = event?.candidates?.[0]?.content?.parts ?? []
        for (const part of parts) {
          // Skip any hidden reasoning ("thought") parts; only the answer is spoken
          if (typeof part.text === 'string' && part.text && !part.thought) {
            spoke = true
            yield part.text
          }
        }
      } catch {
        // partial or non-JSON line; the next chunk completes it
      }
    }
  }
  // A reply with no words (e.g. the output budget spent on reasoning) is a failure, not silence
  if (!spoke) throw new Error('Gemini returned no text')
}
