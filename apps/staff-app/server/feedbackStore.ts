// Where the demo's feedback is kept, so the owner can read it all in one place (/api/demo/stats)
// and download it as a spreadsheet. Each one is also emailed to the team (feedback.ts).
//
// In Upstash when it is connected (one sorted set per space, newest first), otherwise in memory.
// Kept for 12 months, then removed. What is kept: the answers, what they wrote, the email they chose
// to give, and the counts about their demo. Never anything said in the demo.

import { randomUUID } from 'node:crypto'
import { upstashFromEnv } from './counters.ts'
import type { Space } from './demoStats.ts'
import type { Feedback } from './feedback.ts'

export type FeedbackRecord = Feedback & { id: string; at: number }

export type FeedbackStore = {
  add(space: Space, feedback: Feedback, now?: number): Promise<void>
  /** The newest first, at most `limit`, none older than 12 months. */
  list(space: Space, limit?: number, now?: number): Promise<FeedbackRecord[]>
}

export const KEEP_MS = 365 * 24 * 60 * 60 * 1000
const MAX = 2000 // the most kept per space
const keyOf = (space: Space) => `assisa:${space}:feedback`

/** Kept in this server's memory (lost on restart). */
export function memoryFeedbackStore(): FeedbackStore {
  const kept = new Map<Space, FeedbackRecord[]>()
  return {
    async add(space, feedback, now = Date.now()) {
      const all = [{ ...feedback, id: randomUUID(), at: now }, ...(kept.get(space) ?? [])].filter((r) => r.at > now - KEEP_MS)
      kept.set(space, all.slice(0, MAX))
    },
    async list(space, limit = 500, now = Date.now()) {
      return (kept.get(space) ?? []).filter((r) => r.at > now - KEEP_MS).slice(0, limit)
    },
  }
}

/** Kept in Upstash Redis; if it can't be reached, in memory (and said so in the log). */
export function upstashFeedbackStore(url: string, token: string, fallback: FeedbackStore = memoryFeedbackStore()): FeedbackStore {
  const call = async (commands: string[][]) => {
    const response = await fetch(`${url.replace(/\/$/, '')}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(4000),
    })
    if (!response.ok) throw new Error(`status ${response.status}`)
    const out = (await response.json()) as { result?: unknown; error?: string }[]
    const failed = out.find((o) => o.error)
    if (failed) throw new Error(failed.error)
    return out
  }
  const trouble = (what: string, e: unknown) => console.warn(`[feedback] Upstash unavailable for ${what}, using memory: ${e instanceof Error ? e.message : String(e)}`)
  return {
    async add(space, feedback, now = Date.now()) {
      const record: FeedbackRecord = { ...feedback, id: randomUUID(), at: now }
      const key = keyOf(space)
      try {
        await call([
          ['ZADD', key, String(now), JSON.stringify(record)],
          ['ZREMRANGEBYSCORE', key, '-inf', String(now - KEEP_MS)], // older than 12 months
          ['ZREMRANGEBYRANK', key, '0', String(-MAX - 1)], // over the most kept: the oldest go
          ['EXPIRE', key, String(Math.ceil(KEEP_MS / 1000))],
        ])
      } catch (e) {
        trouble('saving', e)
        await fallback.add(space, feedback, now)
      }
    },
    async list(space, limit = 500, now = Date.now()) {
      try {
        const out = await call([['ZRANGE', keyOf(space), '0', String(limit - 1), 'REV']])
        const rows = Array.isArray(out[0]?.result) ? (out[0].result as unknown[]) : []
        return rows
          .map((row) => {
            try {
              return JSON.parse(String(row)) as FeedbackRecord
            } catch {
              return undefined
            }
          })
          .filter((r): r is FeedbackRecord => !!r && typeof r.at === 'number' && r.at > now - KEEP_MS)
      } catch (e) {
        trouble('reading', e)
        return fallback.list(space, limit, now)
      }
    },
  }
}

/** Upstash when it is set up, otherwise memory. */
export function feedbackStoreFromEnv(env: Record<string, string | undefined>): FeedbackStore {
  const upstash = upstashFromEnv(env)
  return upstash ? upstashFeedbackStore(upstash.url, upstash.token) : memoryFeedbackStore()
}
