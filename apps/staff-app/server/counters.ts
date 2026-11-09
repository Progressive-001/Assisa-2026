// Counters for the limits (guest caps, contact form) and the demo's usage counts, shared by every
// copy of the server.
//
// On Vercel the server restarts often and runs as several copies at once, so counts kept in memory
// reset and the limits barely hold. With Upstash Redis connected, the counts live there and survive
// restarts. Set either pair (Vercel's Upstash integration sets one of them for you):
//   UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN, or KV_REST_API_URL + KV_REST_API_TOKEN.
// Without them (a laptop, tests), or if Upstash can't be reached, counts are kept in memory.
//
// Keys hold no personal details: visitors are a short one-way hash of their address.

export type Counters = {
  /** Add one (or `by`) to `key` and return the new count. The count disappears `ttlSeconds` after the first add. */
  add(key: string, ttlSeconds: number, by?: number): Promise<number>
  /** The current counts for `keys` (0 for any not counted yet), in the same order. */
  read(keys: string[]): Promise<number[]>
  /** Where the counts are kept, for the status endpoint. */
  readonly kind: 'shared' | 'memory'
}

/** Counts in this server's memory (reset on restart). */
export function memoryCounters(now: () => number = Date.now): Counters {
  const counts = new Map<string, { n: number; until: number }>()
  return {
    kind: 'memory',
    async add(key, ttlSeconds, by = 1) {
      const t = now()
      const seen = counts.get(key)
      const entry = seen && seen.until > t ? seen : { n: 0, until: t + ttlSeconds * 1000 }
      entry.until = Math.min(entry.until, t + ttlSeconds * 1000)
      entry.n += by
      counts.set(key, entry)
      // Keep the map small: forget counts that have run out.
      if (counts.size > 5000) for (const [k, v] of counts) if (v.until <= t) counts.delete(k)
      return entry.n
    },
    async read(keys) {
      const t = now()
      return keys.map((k) => {
        const seen = counts.get(k)
        return seen && seen.until > t ? seen.n : 0
      })
    },
  }
}

/** Counts in Upstash Redis (one request per count), falling back to memory if it can't be reached. */
export function upstashCounters(url: string, token: string, fallback: Counters = memoryCounters()): Counters {
  let warned = false
  return {
    kind: 'shared',
    async add(key, ttlSeconds, by = 1) {
      try {
        const response = await fetch(`${url.replace(/\/$/, '')}/pipeline`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify([
            by === 1 ? ['INCR', key] : ['INCRBY', key, String(by)],
            ['EXPIRE', key, String(ttlSeconds), 'NX'],
            // A count saved under a longer rule is brought down to today's: nothing outlives what we promise.
            ['EXPIRE', key, String(ttlSeconds), 'LT'],
          ]),
          signal: AbortSignal.timeout(2000),
        })
        if (!response.ok) throw new Error(`status ${response.status}`)
        const out = (await response.json()) as { result?: unknown; error?: string }[]
        const n = Number(out[0]?.result)
        if (!Number.isFinite(n)) throw new Error(out[0]?.error ?? 'no count')
        return n
      } catch (e) {
        if (!warned) console.warn(`[limits] shared counters unavailable, counting in memory: ${e instanceof Error ? e.message : String(e)}`)
        warned = true
        return fallback.add(key, ttlSeconds, by)
      }
    },
    async read(keys) {
      if (!keys.length) return []
      try {
        const response = await fetch(`${url.replace(/\/$/, '')}/pipeline`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify([['MGET', ...keys]]),
          signal: AbortSignal.timeout(4000),
        })
        if (!response.ok) throw new Error(`status ${response.status}`)
        const out = (await response.json()) as { result?: unknown; error?: string }[]
        const values = out[0]?.result
        if (!Array.isArray(values)) throw new Error(out[0]?.error ?? 'no counts')
        return values.map((v) => Number(v) || 0)
      } catch (e) {
        console.warn(`[limits] shared counters unavailable for reading: ${e instanceof Error ? e.message : String(e)}`)
        return fallback.read(keys)
      }
    },
  }
}

/** Upstash's address and token, when either pair of settings is there. */
export function upstashFromEnv(env: Record<string, string | undefined>): { url: string; token: string } | undefined {
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN
  return url && token ? { url, token } : undefined
}

/** Upstash when it is set up, otherwise memory. */
export function countersFromEnv(env: Record<string, string | undefined>): Counters {
  const upstash = upstashFromEnv(env)
  return upstash ? upstashCounters(upstash.url, upstash.token) : memoryCounters()
}
