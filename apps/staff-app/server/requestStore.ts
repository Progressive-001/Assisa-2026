// Where the staff console's requests are kept, with an append-only history of who did what, when
// (PRD v1.2 §18). The browser never reaches this storage: it goes through the REST API in requests.ts.
//
// In Upstash Redis when it is connected (the same settings as counters.ts), otherwise in this
// server's memory (lost on restart). Keys:
//   assisa:requests:<id>         the request, as JSON
//   assisa:requests:index        sorted set of request ids, by when they were started
//   assisa:requests:<id>:audit   list of history entries, oldest first; only ever appended to
//   assisa:requests:<id>:rev     its revision: a number that goes up by one with every save
//
// No lost updates: every save says which revision it was made from (`expect`), and is written only if
// the stored request is still at that revision. Two saves at once (a kiosk's save and an approval,
// two copies of the server) can't overwrite each other: the second is told, reads again and redoes
// its change on top (requestWrites.ts). In Upstash the check and the write are one step (a script).
//
// Unlike the demo's counters, a request is never quietly kept in memory when Upstash can't be
// reached: the API answers 503, so the console knows it isn't saved and keeps it on screen to retry.

import { upstashFromEnv } from './counters.ts'
import { seedRequests } from '../src/data/seed.ts'

/** A request as stored: the console's request record (see AssistedRequest in src/types.ts). */
export type SavedRequest = Record<string, unknown> & { id: string; branch: string; createdAt: number; status: string }

/** One line of a request's history. Field NAMES only, never their values (PRD v1.2 §13, Audit Event). */
export type AuditEntry = {
  at: number
  requestId: string
  /** The request's branch, so its history stays with that branch even once a draft is discarded. */
  branch: string
  /** The staff member signed in on the console that made the change. */
  actor: { id: string; name: string }
  action: 'created' | 'changed' | 'discarded' | 'id-checked'
  /** What changed: top-level names (`identity`, `chat`…) and form fields as `values.<key>`. */
  fields?: string[]
  status?: { from?: string; to: string }
  /** The request's revision after this write. */
  rev?: number
  /** Written by the branch kiosk's own limited session (the customer, not a staff member at a desk). */
  kiosk?: boolean
}

/** Which revision a save was made from: a number, or 'new' when there must be no such request yet. */
export type Expect = number | 'new'

/** A stored request's revision (0 for one saved before revisions were kept). */
export const revOf = (r: Record<string, unknown> | undefined): number => (typeof r?.rev === 'number' && Number.isFinite(r.rev) ? r.rev : 0)

export type RequestStore = {
  /** Where they are kept, for the console: `shared` survives restarts, `memory` doesn't. */
  readonly kind: 'shared' | 'memory'
  /** The newest first, at most `limit`. */
  list(limit: number): Promise<SavedRequest[]>
  get(id: string): Promise<SavedRequest | undefined>
  /** Save the request and add `entry` to its history, together. With `expect`: only if the stored
   *  request is still at that revision; false when someone else saved first (nothing is written).
   *  Without it the request is saved whatever is there: for seeding and tests, never for the API. */
  put(request: SavedRequest, entry: AuditEntry, expect?: Expect): Promise<boolean>
  /** Remove a draft; its history stays, with `entry` added. `expect`: as for `put`. */
  remove(id: string, entry: AuditEntry, expect?: number): Promise<boolean>
  /** Its history, oldest first. */
  history(id: string): Promise<AuditEntry[]>
}

const PREFIX = 'assisa:requests'
export const requestKey = (id: string) => `${PREFIX}:${id}`
export const auditKey = (id: string) => `${PREFIX}:${id}:audit`
export const INDEX_KEY = `${PREFIX}:index`
export const revKey = (id: string) => `${PREFIX}:${id}:rev`
const MAX_HISTORY = 2000 // the most history entries read back for one request

// The check and the write as one step in Redis (a script runs alone: nothing else gets in between).
// KEYS: the request, its revision, the index, its history. 1: written; 0: someone else saved first.
/** ARGV: the revision it was made from (or 'new'), the request, its new revision, when it was started, its id, the history entry. */
export const PUT_IF = `
local rev = redis.call('GET', KEYS[2])
if ARGV[1] == 'new' then
  if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
else
  if redis.call('EXISTS', KEYS[1]) == 0 then return 0 end
  if (rev or '0') ~= ARGV[1] then return 0 end
end
redis.call('SET', KEYS[1], ARGV[2])
redis.call('SET', KEYS[2], ARGV[3])
redis.call('ZADD', KEYS[3], ARGV[4], ARGV[5])
redis.call('RPUSH', KEYS[4], ARGV[6])
return 1`
/** ARGV: the revision it was made from, its id, the history entry. */
export const REMOVE_IF = `
local rev = redis.call('GET', KEYS[2])
if redis.call('EXISTS', KEYS[1]) == 0 then return 0 end
if (rev or '0') ~= ARGV[1] then return 0 end
redis.call('DEL', KEYS[1])
redis.call('DEL', KEYS[2])
redis.call('ZREM', KEYS[3], ARGV[2])
redis.call('RPUSH', KEYS[4], ARGV[3])
return 1`

/** Kept in this server's memory (lost on restart). `examples`: synthetic requests to start with. */
export function memoryRequestStore(examples: SavedRequest[] = []): RequestStore {
  const requests = new Map<string, SavedRequest>()
  const audits = new Map<string, AuditEntry[]>()
  const append = (entry: AuditEntry) => audits.set(entry.requestId, [...(audits.get(entry.requestId) ?? []), entry])
  for (const r of examples) {
    requests.set(r.id, r)
    append({ at: r.createdAt, requestId: r.id, branch: r.branch, actor: { id: 'example', name: 'Example data' }, action: 'created', status: { to: r.status } })
  }
  const copy = <T>(v: T): T => structuredClone(v)
  return {
    kind: 'memory',
    async list(limit) {
      return [...requests.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, limit).map(copy)
    },
    async get(id) {
      const r = requests.get(id)
      return r && copy(r)
    },
    // One step each (nothing is awaited between the check and the write).
    async put(request, entry, expect) {
      const now = requests.get(request.id)
      if (expect !== undefined && (expect === 'new' ? !!now : !now || revOf(now) !== expect)) return false
      requests.set(request.id, copy(request))
      append(copy(entry))
      return true
    },
    async remove(id, entry, expect) {
      const now = requests.get(id)
      if (expect !== undefined && (!now || revOf(now) !== expect)) return false
      requests.delete(id)
      append(copy(entry))
      return true
    },
    async history(id) {
      return copy((audits.get(id) ?? []).slice(0, MAX_HISTORY))
    },
  }
}

/** Kept in Upstash Redis, through its REST API. Throws when Upstash can't be reached. */
export function upstashRequestStore(url: string, token: string): RequestStore {
  const base = url.replace(/\/$/, '')
  // `/multi-exec` runs the commands as one transaction (a request and its history entry together).
  const call = async (commands: string[][], path: 'pipeline' | 'multi-exec' = 'pipeline') => {
    const send = () =>
      fetch(`${base}/${path}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(commands),
        signal: AbortSignal.timeout(8000),
      })
    // A slow connection can miss once (the first answer can take seconds): try again before giving up,
    // unless the call adds to the history (a second try could add the same line twice).
    const repeatable = !commands.some((c) => c[0] === 'RPUSH' || c[0] === 'EVAL')
    const response = await send().catch((e: unknown) => (repeatable ? send() : Promise.reject(e)))
    if (!response.ok) throw new Error(`Upstash status ${response.status}`)
    const out = (await response.json()) as { result?: unknown; error?: string }[]
    const failed = Array.isArray(out) ? out.find((o) => o?.error) : { error: 'unexpected reply' }
    if (failed) throw new Error(`Upstash: ${failed.error}`)
    return out.map((o) => o.result)
  }
  const parse = <T>(raw: unknown): T | undefined => {
    if (typeof raw !== 'string') return undefined
    try {
      return JSON.parse(raw) as T
    } catch {
      return undefined
    }
  }
  return {
    kind: 'shared',
    async list(limit) {
      const [ids] = await call([['ZRANGE', INDEX_KEY, '0', String(limit - 1), 'REV']])
      if (!Array.isArray(ids) || !ids.length) return []
      const [rows] = await call([['MGET', ...ids.map((id) => requestKey(String(id)))]])
      return (Array.isArray(rows) ? rows : []).map((row) => parse<SavedRequest>(row)).filter((r): r is SavedRequest => !!r && typeof r.id === 'string')
    },
    async get(id) {
      const [row] = await call([['GET', requestKey(id)]])
      return parse<SavedRequest>(row)
    },
    async put(request, entry, expect) {
      if (expect !== undefined) {
        const keys = [requestKey(request.id), revKey(request.id), INDEX_KEY, auditKey(request.id)]
        const [wrote] = await call([['EVAL', PUT_IF, String(keys.length), ...keys, String(expect), JSON.stringify(request), String(revOf(request)), String(request.createdAt), request.id, JSON.stringify(entry)]])
        return Number(wrote) === 1
      }
      await call(
        [
          ['SET', requestKey(request.id), JSON.stringify(request)],
          ['ZADD', INDEX_KEY, String(request.createdAt), request.id],
          ['RPUSH', auditKey(request.id), JSON.stringify(entry)],
        ],
        'multi-exec',
      )
      return true
    },
    async remove(id, entry, expect) {
      if (expect !== undefined) {
        const keys = [requestKey(id), revKey(id), INDEX_KEY, auditKey(id)]
        const [wrote] = await call([['EVAL', REMOVE_IF, String(keys.length), ...keys, String(expect), id, JSON.stringify(entry)]])
        return Number(wrote) === 1
      }
      await call(
        [
          ['DEL', requestKey(id)],
          ['ZREM', INDEX_KEY, id],
          ['RPUSH', auditKey(id), JSON.stringify(entry)],
        ],
        'multi-exec',
      )
      return true
    },
    async history(id) {
      const [rows] = await call([['LRANGE', auditKey(id), '0', String(MAX_HISTORY - 1)]])
      return (Array.isArray(rows) ? rows : []).map((row) => parse<AuditEntry>(row)).filter((e): e is AuditEntry => !!e && typeof e.at === 'number')
    },
  }
}

/** Upstash when it is set up; otherwise memory, starting with the synthetic example requests. */
export function requestStoreFromEnv(env: Record<string, string | undefined>): RequestStore {
  const upstash = upstashFromEnv(env)
  return upstash ? upstashRequestStore(upstash.url, upstash.token) : memoryRequestStore(seedRequests() as unknown as SavedRequest[])
}
