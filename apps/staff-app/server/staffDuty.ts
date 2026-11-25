// "On duty": the staff the branch kiosk offers its customers ("Who is attending to you today?"). That
// is everyone who signed in at that branch today and hasn't switched themselves to "On a break".
//
//   GET  /api/staff/branch   → { staff: [{ name }] }  the on-duty staff at your branch (names only)
//   POST /api/staff/duty     { on?: boolean } → { on }  your own switch. Without `on`: "I'm here",
//                            on duty unless you switched yourself off earlier today.
//
// Who may use it: the same as the saved requests (requestsAccess in voiceProxy.ts). Never demo guests.
// Signing in with a staff account counts as on duty (staffAuth.ts calls markOnDuty); the demo
// sign-in has no server session, so the console says so itself (POST with on: true).
//
// Kept per staff member per day (in Lagos), under a one-way code of their account's email (staff
// accounts) or of the demo staff's id (the demo sign-in): never a name or an email. In Upstash when
// it is connected, otherwise in memory; if Upstash can't be reached, in memory too (like counters.ts).
// Each day's switches are forgotten after two days.

import type { IncomingMessage, ServerResponse } from 'node:http'
import { upstashFromEnv } from './counters.ts'
import { visitorKey } from './guestLimits.ts'
import { json, readBody } from './http.ts'
import { KIOSK_ONLY, type Access } from './requests.ts'

export type DutyStore = {
  /** Where the switches are kept: `shared` survives restarts, `memory` doesn't. */
  readonly kind: 'shared' | 'memory'
  /** Each one's switch on `day`: true on duty, false on a break, undefined not signed in that day. */
  read(day: string, ids: string[]): Promise<(boolean | undefined)[]>
  write(day: string, id: string, on: boolean): Promise<void>
}

const KEEP_S = 2 * 24 * 60 * 60
const keyOf = (day: string, id: string) => `assisa:staff:duty:${day}:${visitorKey(`staff:${id}`)}`

/** The day in Lagos (UTC+1, no summer time): a new day starts at midnight in Nigeria. */
export const dutyDay = (now = Date.now()) => new Date(now + 60 * 60 * 1000).toISOString().slice(0, 10)

/** Kept in this server's memory (lost on restart). */
export function memoryDutyStore(now: () => number = Date.now): DutyStore {
  const kept = new Map<string, { on: boolean; until: number }>()
  return {
    kind: 'memory',
    async read(day, ids) {
      const t = now()
      return ids.map((id) => {
        const seen = kept.get(keyOf(day, id))
        return seen && seen.until > t ? seen.on : undefined
      })
    },
    async write(day, id, on) {
      const t = now()
      kept.set(keyOf(day, id), { on, until: t + KEEP_S * 1000 })
      // Keep the map small: forget old days.
      if (kept.size > 5000) for (const [k, v] of kept) if (v.until <= t) kept.delete(k)
    },
  }
}

/** Kept in Upstash Redis; if it can't be reached, in memory (and said so in the log). */
export function upstashDutyStore(url: string, token: string, fallback: DutyStore = memoryDutyStore()): DutyStore {
  const call = async (commands: string[][]) => {
    const response = await fetch(`${url.replace(/\/$/, '')}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(4000),
    })
    if (!response.ok) throw new Error(`status ${response.status}`)
    const out = (await response.json()) as { result?: unknown; error?: string }[]
    const failed = Array.isArray(out) ? out.find((o) => o?.error) : { error: 'unexpected reply' }
    if (failed) throw new Error(failed.error)
    return out.map((o) => o.result)
  }
  let warned = false
  const trouble = (e: unknown) => {
    if (!warned) console.warn(`[duty] Upstash unavailable, keeping who is on duty in memory: ${e instanceof Error ? e.message : String(e)}`)
    warned = true
  }
  return {
    kind: 'shared',
    async read(day, ids) {
      if (!ids.length) return []
      try {
        const [values] = await call([['MGET', ...ids.map((id) => keyOf(day, id))]])
        if (!Array.isArray(values)) throw new Error('no values')
        return values.map((v) => (v === '1' ? true : v === '0' ? false : undefined))
      } catch (e) {
        trouble(e)
        return fallback.read(day, ids)
      }
    },
    async write(day, id, on) {
      try {
        await call([['SET', keyOf(day, id), on ? '1' : '0', 'EX', String(KEEP_S)]])
      } catch (e) {
        trouble(e)
      }
      // Memory too, so a switch made while Upstash was down still counts on this copy of the server.
      await fallback.write(day, id, on)
    },
  }
}

/** Upstash when it is set up, otherwise memory. */
export function dutyStoreFromEnv(env: Record<string, string | undefined>): DutyStore {
  const upstash = upstashFromEnv(env)
  return upstash ? upstashDutyStore(upstash.url, upstash.token) : memoryDutyStore()
}

/** Signed in: on duty today (a new sign-in after a break counts as being back). */
export const markOnDuty = (store: DutyStore, id: string, now = Date.now()) => store.write(dutyDay(now), id, true)

/** A staff member the kiosk can offer: `id` is their account's email, or the demo staff's id. */
export type Rostered = { id: string; name: string }

export const isDutyPath = (url: string) => url === '/api/staff/branch' || url === '/api/staff/duty'

/** Handles /api/staff/branch and /api/staff/duty. `roster`: the staff at a branch. */
export async function handleDuty(store: DutyStore, roster: (branch: string) => Rostered[], access: Access, req: IncomingMessage, res: ServerResponse, url: string, now = Date.now()): Promise<void> {
  res.setHeader('Cache-Control', 'no-store')
  if (access.guest) return json(res, 403, { error: 'The demo doesn’t use the staff list' })
  if (!access.allowed || !access.actor) return json(res, 401, { error: access.needed ?? 'Staff sign-in needed' })
  const actor = access.actor
  const day = dutyDay(now)

  if (url === '/api/staff/branch') {
    if (req.method !== 'GET') return json(res, 405, { error: 'GET only' })
    // Names only: never an email, a role, or anyone at another branch.
    const staff = roster(actor.branch)
    const on = await store.read(day, staff.map((s) => s.id))
    return json(res, 200, { staff: staff.filter((_, i) => on[i] === true).map((s) => ({ name: s.name })) })
  }

  if (req.method !== 'POST') return json(res, 405, { error: 'POST only' })
  // The kiosk's tablet shows who is on duty; it never switches anyone on or off.
  if (access.kiosk) return json(res, 403, { error: KIOSK_ONLY })
  if (!/^application\/json\b/i.test(String(req.headers['content-type'] ?? ''))) return json(res, 415, { error: 'Send JSON' })
  let input: unknown
  try {
    input = JSON.parse((await readBody(req, 512)).toString('utf8') || '{}')
  } catch {
    return json(res, 400, { error: 'Not valid JSON' })
  }
  const given = typeof input === 'object' && input !== null ? (input as { on?: unknown }).on : undefined
  if (given !== undefined && typeof given !== 'boolean') return json(res, 400, { error: 'on must be true or false' })
  const [was] = await store.read(day, [actor.id])
  const on = given ?? was ?? true
  if (on !== was) await store.write(day, actor.id, on)
  return json(res, 200, { on })
}
