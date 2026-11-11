// One-tap approval links: a supervisor approves (or declines) the refund Assisa prepared from their
// phone, without opening the console. The link is a small signed note, like the staff session
// (staffSession.ts), so every copy of the server can check it:
//
//   /approve/<note>.<signature>   note = which case, what it does, how much, a one-off code, until when
//                                 signature = HMAC-SHA256 of the note
//
// It works once (the one-off code is kept as used, in Upstash when connected, else memory), for 24
// hours, and only while the case still asks for exactly that: a changed amount ends it. Opening it
// still needs a staff sign-in; the link alone decides nothing.

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { upstashFromEnv } from './counters.ts'

/** How long a link works. */
export const LINK_MS = 24 * 60 * 60 * 1000
/** A used code is kept a little longer than any link could last. */
const USED_SECONDS = 90_000

export type LinkNote = {
  /** The request. */
  id: string
  /** What the case prepared (refund, reverse-duplicate), and how much: a change ends the link. */
  kind: string
  amount: number
  /** A one-off code: the link works once. */
  nonce: string
  /** Works until (ms). */
  exp: number
}

const b64 = (data: Buffer | string) => Buffer.from(data).toString('base64url')

/** The key links are signed with: made from a secret, kept apart from its other uses. Without a
 *  secret (a laptop), a random one for this process: links then work until the server restarts. */
export function linkKeyFrom(secret: string | undefined): Buffer {
  return createHmac('sha256', secret || randomBytes(32)).update('assisa:case-links').digest()
}

const mac = (body: string, key: Buffer) => createHmac('sha256', key).update(body).digest()

/** A new link's token for this case. */
export function signLink(key: Buffer, note: Omit<LinkNote, 'nonce' | 'exp'>, now = Date.now()): { token: string; note: LinkNote } {
  const full: LinkNote = { ...note, nonce: randomBytes(12).toString('base64url'), exp: now + LINK_MS }
  const body = b64(JSON.stringify(full))
  return { token: `${body}.${b64(mac(body, key))}`, note: full }
}

/** The link's note when it is genuine and still in time; otherwise undefined. */
export function readLink(key: Buffer, token: string, now = Date.now()): LinkNote | undefined {
  const [body, signature, extra] = token.split('.')
  if (!body || !signature || extra !== undefined) return undefined
  const given = Buffer.from(signature, 'base64url')
  const expected = mac(body, key)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return undefined
  let note: LinkNote
  try {
    note = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as LinkNote
  } catch {
    return undefined
  }
  if (typeof note.id !== 'string' || typeof note.kind !== 'string' || typeof note.nonce !== 'string' || !Number.isFinite(note.amount) || !Number.isFinite(note.exp)) return undefined
  return note.exp > now ? note : undefined
}

/** Which links were used. */
export type UsedLinks = {
  /** Mark it used; false when it was used already. */
  claim(nonce: string): Promise<boolean>
  used(nonce: string): Promise<boolean>
  /** Give it back (the bank didn't answer, so nothing was decided). */
  release(nonce: string): Promise<void>
}

const keyOf = (nonce: string) => `assisa:case-link:${nonce}`

/** Kept in this server's memory (lost on restart). */
export function memoryUsedLinks(now: () => number = Date.now): UsedLinks {
  const used = new Map<string, number>()
  return {
    async claim(nonce) {
      const t = now()
      const until = used.get(nonce)
      if (until && until > t) return false
      used.set(nonce, t + USED_SECONDS * 1000)
      if (used.size > 5000) for (const [k, v] of used) if (v <= t) used.delete(k)
      return true
    },
    async used(nonce) {
      return (used.get(nonce) ?? 0) > now()
    },
    async release(nonce) {
      used.delete(nonce)
    },
  }
}

/** Kept in Upstash Redis. Throws when it can't be reached (a link is never let through twice). */
export function upstashUsedLinks(url: string, token: string): UsedLinks {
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
    async claim(nonce) {
      return (await call(['SET', keyOf(nonce), '1', 'NX', 'EX', String(USED_SECONDS)])) === 'OK'
    },
    async used(nonce) {
      return Number(await call(['EXISTS', keyOf(nonce)])) > 0
    },
    async release(nonce) {
      await call(['DEL', keyOf(nonce)])
    },
  }
}

/** Upstash when it is set up, otherwise memory. */
export function usedLinksFromEnv(env: Record<string, string | undefined>): UsedLinks {
  const upstash = upstashFromEnv(env)
  return upstash ? upstashUsedLinks(upstash.url, upstash.token) : memoryUsedLinks()
}

/** What signs the links: the staff session's secret when there is one, else the visitor-code key. */
export const linkSecretFrom = (env: Record<string, string | undefined>): string | undefined =>
  ((env.STAFF_SESSION_SECRET ?? '').length >= 32 ? env.STAFF_SESSION_SECRET : undefined) || env.VISITOR_SECRET || env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || undefined
