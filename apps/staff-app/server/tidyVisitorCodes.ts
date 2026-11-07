// A one-off tidy-up of the demo counts in Upstash, so nothing outlives what the privacy page promises.
//
//   - Visitor codes made before they had a secret key ("assisa:<space>:person:<code>") are removed.
//     They were a plain hash of a network address, which can be undone by trying every address.
//     Codes now live under "visitor:", so new ones are never touched. All-time totals are untouched
//     too, so nothing is lost from the stats page (returning people are counted once more, once).
//   - All-time totals saved under the old 10-year rule are brought down to 3 years (never raised).
//
// Counts and names only: it never reads a value. Run by scripts/tidy-visitor-codes.mjs.

/** Sends Redis commands to Upstash in one request; returns each command's result. */
export type Redis = (commands: string[][]) => Promise<unknown[]>

const ALWAYS = 3 * 365 * 24 * 60 * 60

export type TidyResult = { oldCodes: number; totals: number }

/** Every key matching `pattern`, a page at a time. */
async function keysMatching(redis: Redis, pattern: string): Promise<string[]> {
  const keys = new Set<string>()
  let cursor = '0'
  do {
    const [page] = await redis([['SCAN', cursor, 'MATCH', pattern, 'COUNT', '500']])
    if (!Array.isArray(page) || page.length < 2 || !Array.isArray(page[1])) throw new Error('Upstash gave an unexpected answer to SCAN')
    cursor = String(page[0])
    for (const k of page[1]) keys.add(String(k))
  } while (cursor !== '0')
  return [...keys]
}

/** Find (and, with `apply`, tidy) the old codes and long-lived totals. Without `apply`, changes nothing. */
export async function tidyVisitorCodes(redis: Redis, apply: boolean): Promise<TidyResult> {
  const oldCodes = (await keysMatching(redis, 'assisa:*:person:*')).filter((k) => /^assisa:[a-z-]+:person:[0-9a-f]+$/.test(k))
  const totals = (await keysMatching(redis, 'assisa:*:all:*')).filter((k) => /^assisa:[a-z-]+:all:/.test(k))
  if (apply) {
    for (let i = 0; i < oldCodes.length; i += 200) await redis([['DEL', ...oldCodes.slice(i, i + 200)]])
    for (let i = 0; i < totals.length; i += 200) await redis(totals.slice(i, i + 200).map((k) => ['EXPIRE', k, String(ALWAYS), 'LT']))
  }
  return { oldCodes: oldCodes.length, totals: totals.length }
}

/** Upstash's REST API as a Redis. */
export function upstashRedis(url: string, token: string): Redis {
  return async (commands) => {
    const response = await fetch(`${url.replace(/\/$/, '')}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error(`Upstash answered ${response.status}`)
    const out = (await response.json()) as { result?: unknown; error?: string }[]
    const failed = out.find((o) => o.error)
    if (failed) throw new Error(failed.error)
    return out.map((o) => o.result)
  }
}
