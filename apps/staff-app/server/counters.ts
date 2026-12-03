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
  /** As `add`, for what must hold on every copy of the server (a sign-in lockout, a sign-out): when the
   *  shared store can't be reached it THROWS, instead of counting quietly in this copy's memory (where
   *  the other copies, and the next cold start, would never see it). */
  addSure(key: string, ttlSeconds: number, by?: number): Promise<number>
  /** As `read`, with the same difference: throws when the shared store can't be reached. */
  readSure(keys: string[]): Promise<number[]>
  /** The keys that start with `prefix` and have not run out (for a count kept under a name that says what it counts). */
  keys(prefix: string): Promise<string[]>
  /** Where the counts are kept, for the status endpoint. */
  readonly kind: 'shared' | 'memory'
}

/** Counts in this server's memory (reset on restart). */
export function memoryCounters(now: () => number = Date.now): Counters {
  const counts = new Map<string, { n: number; until: number }>()
  const self: Counters = {
    kind: 'memory',
    // Memory is the only place there is: nothing to fall back from.
    addSure: (key, ttlSeconds, by) => self.add(key, ttlSeconds, by),
    readSure: (keys) => self.read(keys),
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
    async keys(prefix) {
      const t = now()
      return [...counts].filter(([k, v]) => k.startsWith(prefix) && v.until > t).map(([k]) => k)
    },
  }
  return self
}

/** Counts in Upstash Redis (one request per count). `add` and `read` fall back to memory if it can't
 *  be reached (a limit that is a courtesy, like a guest's daily cap). `addSure` and `readSure` never
 *  do: they throw, for what must hold on every copy of the server (a lockout, a sign-out). */
export function upstashCounters(url: string, token: string, fallback: Counters = memoryCounters()): Counters {
  let warned = false
  const base = url.replace(/\/$/, '')
  const sure = {
    async add(key: string, ttlSeconds: number, by = 1) {
      const response = await fetch(`${base}/pipeline`, {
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
    },
    async read(keys: string[]) {
      if (!keys.length) return []
      const response = await fetch(`${base}/pipeline`, {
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
    },
  }
  return {
    kind: 'shared',
    addSure: sure.add,
    readSure: sure.read,
    async add(key, ttlSeconds, by = 1) {
      try {
        return await sure.add(key, ttlSeconds, by)
      } catch (e) {
        if (!warned) console.warn(`[limits] shared counters unavailable, counting in memory: ${e instanceof Error ? e.message : String(e)}`)
        warned = true
        return fallback.add(key, ttlSeconds, by)
      }
    },
    async read(keys) {
      try {
        return await sure.read(keys)
      } catch (e) {
        console.warn(`[limits] shared counters unavailable for reading: ${e instanceof Error ? e.message : String(e)}`)
        return fallback.read(keys)
      }
    },
    async keys(prefix) {
      try {
        const found: string[] = []
        let cursor = '0'
        // A few hundred keys at most under one prefix: a handful of rounds.
        for (let round = 0; round < 20; round++) {
          const response = await fetch(`${url.replace(/\/$/, '')}/pipeline`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify([['SCAN', cursor, 'MATCH', `${prefix}*`, 'COUNT', '500']]),
            signal: AbortSignal.timeout(4000),
          })
          if (!response.ok) throw new Error(`status ${response.status}`)
          const out = (await response.json()) as { result?: unknown; error?: string }[]
          const result = out[0]?.result
          if (!Array.isArray(result) || !Array.isArray(result[1])) throw new Error(out[0]?.error ?? 'no keys')
          found.push(...result[1].map(String))
          cursor = String(result[0])
          if (cursor === '0') break
        }
        return [...new Set(found)]
      } catch (e) {
        console.warn(`[limits] shared counters unavailable for listing: ${e instanceof Error ? e.message : String(e)}`)
        return fallback.keys(prefix)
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
