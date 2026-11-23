import { Redis } from '@upstash/redis'

/**
 * Small shared key-value store for state that must be consistent across
 * serverless instances: single-use vault nonces and the faucet rate limit.
 *
 * Production: Upstash Redis over HTTPS (works on Vercel functions).
 *   UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN
 *   (or KV_REST_API_URL / KV_REST_API_TOKEN from the Vercel marketplace integration)
 * Local dev: an in-memory map shared by every route in the process.
 */

export interface KV {
  /** Store a JSON value with a TTL. */
  setJson(key: string, value: unknown, ttlSeconds: number): Promise<void>
  /** Atomically read and delete. Returns null if missing or expired. */
  takeJson<T>(key: string): Promise<T | null>
  /** Set only if absent (atomic). Returns true if this call set it. */
  setIfAbsent(key: string, ttlSeconds: number): Promise<boolean>
  del(key: string): Promise<void>
}

export class KvNotConfiguredError extends Error {
  constructor() {
    super(
      'Shared store not configured: set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN. ' +
        'Serverless instances do not share memory, so nonces would fail at random without it.'
    )
  }
}

class UpstashKV implements KV {
  constructor(private redis: Redis) {}

  async setJson(key: string, value: unknown, ttlSeconds: number) {
    await this.redis.set(key, value, { ex: ttlSeconds })
  }

  async takeJson<T>(key: string) {
    return (await this.redis.getdel<T>(key)) ?? null
  }

  async setIfAbsent(key: string, ttlSeconds: number) {
    return (await this.redis.set(key, 1, { nx: true, ex: ttlSeconds })) === 'OK'
  }

  async del(key: string) {
    await this.redis.del(key)
  }
}

class MemoryKV implements KV {
  private store = new Map<string, { value: unknown; expiresAt: number }>()

  private live(key: string) {
    const entry = this.store.get(key)
    if (!entry) return undefined
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key)
      return undefined
    }
    return entry
  }

  async setJson(key: string, value: unknown, ttlSeconds: number) {
    this.store.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 })
  }

  async takeJson<T>(key: string) {
    const entry = this.live(key)
    this.store.delete(key)
    return entry ? (entry.value as T) : null
  }

  async setIfAbsent(key: string, ttlSeconds: number) {
    if (this.live(key)) return false
    this.store.set(key, { value: 1, expiresAt: Date.now() + ttlSeconds * 1000 })
    return true
  }

  async del(key: string) {
    this.store.delete(key)
  }
}

const globalForKv = globalThis as unknown as { __dnrKv?: KV }

export function getKv(): KV {
  if (globalForKv.__dnrKv) return globalForKv.__dnrKv

  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN

  if (url && token) {
    globalForKv.__dnrKv = new UpstashKV(new Redis({ url, token }))
  } else if (process.env.VERCEL) {
    // Never fall back to memory on serverless: it would silently break single-use nonces
    throw new KvNotConfiguredError()
  } else {
    globalForKv.__dnrKv = new MemoryKV()
  }
  return globalForKv.__dnrKv
}
