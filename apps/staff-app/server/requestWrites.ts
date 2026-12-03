// Changing a saved request without losing anyone else's change (requestStore.ts keeps a revision).
//
// Every writer (a save from a screen, the ID check, Assisa's casework, a decision) goes through
// `update`: read the request as it is now, work out the change, and save it only if nobody else saved
// in between. If someone did, read again and redo the change on top of theirs. So a kiosk's save that
// lands during an approval is applied to the approved request, never over it.
//
// `Locks`: "being looked into or decided right now", shared by every copy of the server when Upstash
// is connected (a lock kept in one copy's memory doesn't stop another copy). In memory otherwise.

import { randomBytes } from 'node:crypto'
import { withoutConversation } from './conversation.ts'
import { upstashFromEnv } from './counters.ts'
import { revOf, type AuditEntry, type RequestStore, type SavedRequest } from './requestStore.ts'

/** What a writer decides once it sees the request as it is now. */
export type Step<R> =
  /** Save `write` (its revision is set here) with `entry` in its history, then answer with `done`. */
  | { write: SavedRequest; entry: AuditEntry; done: (saved: SavedRequest) => R }
  /** Remove it (a draft), with `entry` in its history. */
  | { remove: true; entry: AuditEntry; done: () => R }
  /** Nothing to save: answer with this. */
  | { stop: R }

/** Too many others saved at the same moment: the caller says "try again". */
export class Contended extends Error {
  constructor() {
    super('The request kept changing while it was being saved')
  }
}

const TRIES = 8

/** Read, change, save: written only if nobody else saved in between; otherwise read again and redo.
 *  `step` may run more than once, so it must not do anything that can't be repeated (pay, send). */
export async function update<R>(store: RequestStore, id: string, step: (latest: SavedRequest | undefined) => Step<R> | Promise<Step<R>>): Promise<R> {
  for (let i = 0; i < TRIES; i++) {
    const latest = await store.get(id)
    const next = await step(latest)
    if ('stop' in next) return next.stop
    if ('remove' in next) {
      if (!latest) return next.done()
      if (await store.remove(id, { ...next.entry, rev: revOf(latest) + 1 }, revOf(latest))) return next.done()
      continue
    }
    const rev = revOf(latest) + 1
    // Whatever is written, the conversation is never kept (conversation.ts).
    const saved: SavedRequest = { ...withoutConversation(next.write), rev }
    if (await store.put(saved, { ...next.entry, rev }, latest ? revOf(latest) : 'new')) return next.done(saved)
  }
  throw new Contended()
}

// ── "Busy" locks ──

export type Locks = {
  /** Take the lock for `seconds` at most; undefined when someone else holds it. The answer gives it back. */
  take(name: string, seconds: number): Promise<(() => Promise<void>) | undefined>
  readonly kind: 'shared' | 'memory'
}

/** Kept in this server's memory: enough for a laptop and for practice mode (one copy of the server). */
export function memoryLocks(now: () => number = Date.now): Locks {
  const held = new Map<string, { owner: string; until: number }>()
  return {
    kind: 'memory',
    async take(name, seconds) {
      const t = now()
      const holder = held.get(name)
      if (holder && holder.until > t) return undefined
      const owner = randomBytes(8).toString('hex')
      held.set(name, { owner, until: t + seconds * 1000 })
      return async () => {
        if (held.get(name)?.owner === owner) held.delete(name)
      }
    },
  }
}

const lockKey = (name: string) => `assisa:lock:${name}`
/** Give a lock back only if it is still ours (it may have run out and been taken by someone else). */
export const UNLOCK_IF = `if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end`

/** Kept in Upstash Redis, so every copy of the server sees it. Throws when it can't be reached:
 *  nothing is looked into or decided without the lock. */
export function upstashLocks(url: string, token: string): Locks {
  const base = url.replace(/\/$/, '')
  const call = async (command: string[]) => {
    const response = await fetch(`${base}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify([command]),
      signal: AbortSignal.timeout(4000),
    })
    if (!response.ok) throw new Error(`Upstash status ${response.status}`)
    const out = (await response.json()) as { result?: unknown; error?: string }[]
    if (!Array.isArray(out) || out[0]?.error) throw new Error(`Upstash: ${out[0]?.error ?? 'unexpected reply'}`)
    return out[0].result
  }
  return {
    kind: 'shared',
    async take(name, seconds) {
      const owner = randomBytes(16).toString('hex')
      if ((await call(['SET', lockKey(name), owner, 'NX', 'EX', String(seconds)])) !== 'OK') return undefined
      // If giving it back fails, it runs out by itself after `seconds`.
      return async () => void (await call(['EVAL', UNLOCK_IF, '1', lockKey(name), owner]).catch(() => undefined))
    },
  }
}

/** Upstash when it is set up, otherwise memory. */
export function locksFromEnv(env: Record<string, string | undefined>): Locks {
  const upstash = upstashFromEnv(env)
  return upstash ? upstashLocks(upstash.url, upstash.token) : memoryLocks()
}
