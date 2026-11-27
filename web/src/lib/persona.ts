/**
 * The persona's language model: Google Gemini over its REST streaming API
 * (free API key from aistudio.google.com; no SDK). Swap providers here only.
 *
 *   GEMINI_API_KEY  required
 *   GEMINI_MODEL    optional, defaults to DEFAULT_MODEL
 */

const DEFAULT_MODEL = 'gemini-2.5-flash'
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

/** Stream the persona's reply as text chunks. */
export async function* streamPersona(system: string, turns: Turn[]): AsyncGenerator<string> {
  if (!personaConfigured()) throw new PersonaNotConfiguredError()
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL

  const res = await fetch(`${API}/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': process.env.GEMINI_API_KEY!,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: turns.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.text }] })),
      generationConfig: { maxOutputTokens: 1000, temperature: 0.7 },
    }),
  })

  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Gemini request failed (${res.status}): ${detail.slice(0, 200)}`)
  }

  const reader = res.body.getReader()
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
        for (const part of parts) if (typeof part.text === 'string' && part.text) yield part.text
      } catch {
        // partial or non-JSON line; the next chunk completes it
      }
    }
  }
}
