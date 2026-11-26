// Where the staff console's requests are kept, with an append-only history of who did what, when
// (PRD v1.2 §18). The browser never reaches this storage: it goes through the REST API in requests.ts.
//
// In Upstash Redis when it is connected (the same settings as counters.ts), otherwise in this
// server's memory (lost on restart). Keys:
//   assisa:requests:<id>         the request, as JSON
//   assisa:requests:index        sorted set of request ids, by when they were started
//   assisa:requests:<id>:audit   list of history entries, oldest first; only ever appended to
//   assisa:requests:<id>:rev     its revision: a number that goes up by one with every save
//   assisa:requests:clocked      set once every older request has a time to go (below)
//   assisa:requests:swept        held for an hour after a sweep
//
// No lost updates: every save says which revision it was made from (`expect`), and is written only if
// the stored request is still at that revision. Two saves at once (a kiosk's save and an approval,
// two copies of the server) can't overwrite each other: the second is told, reads again and redoes
// its change on top (requestWrites.ts). In Upstash the check and the write are one step (a script).
//
// Nothing is kept for ever. A request, its revision and its history all go REQUEST_RETENTION_DAYS
// (90 unless set) after the last thing recorded in its history: every save sets that time on all
// three (in Upstash, as the keys' own expiry, in the same step as the save), so they are gone from
// storage when it comes, whether or not anyone opens the console. A history with no request left
// (a discarded draft) goes the same way, a period after its last line. `sweep` tidies up after
// them: it takes the IDs of requests that have gone out of the index, and puts a time on anything
// saved before there was a period (counted from its last history line; gone at once if that has
// passed already). In memory the same times are kept and acted on.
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
  /** `exported`: a manager took a copy of everything held on the request. `erased`: a manager
   *  deleted the request, with every detail of the customer in it; this line is what is left. */
  action: 'created' | 'changed' | 'discarded' | 'id-checked' | 'exported' | 'erased'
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
  /** Remove a request (a discarded draft; a customer's details deleted on request); its history
   *  stays, with `entry` added. `expect`: as for `put`. */
  remove(id: string, entry: AuditEntry, expect?: number): Promise<boolean>
  /** Add a line to a request's history without changing the request (a copy was exported). */
  note(entry: AuditEntry): Promise<void>
  /** Its history, oldest first. */
  history(id: string): Promise<AuditEntry[]>
  /** Days a request is kept after the last thing recorded in its history. */
  readonly retentionDays: number
  /** Tidy up after requests whose time has come (they are gone already): their IDs leave the index,
   *  and anything saved before there was a retention period gets its time, or goes if that has
   *  passed. How many requests went. Shared storage does it once an hour at most, unless `now`. */
  sweep(now?: boolean): Promise<number>
}

const PREFIX = 'assisa:requests'
export const requestKey = (id: string) => `${PREFIX}:${id}`
export const auditKey = (id: string) => `${PREFIX}:${id}:audit`
export const INDEX_KEY = `${PREFIX}:index`
export const revKey = (id: string) => `${PREFIX}:${id}:rev`
const MAX_HISTORY = 2000 // the most history entries read back for one request

// ── How long a request is kept ──

/** Days a request is kept after the last thing recorded in its history, unless REQUEST_RETENTION_DAYS
 *  says otherwise. Long enough for a complaint to be settled, disputed and looked at again; short
 *  enough that Assisa is never the place a customer's details pile up (the bank's own complaints
 *  system keeps the record it must). For the bank to set. */
export const DEFAULT_RETENTION_DAYS = 90
const MAX_RETENTION_DAYS = 3650
const DAY_MS = 24 * 60 * 60_000

/** REQUEST_RETENTION_DAYS as whole days, from 1 to 3650; anything else (unset, 0, "never") is the
 *  default: there is no setting that keeps requests for ever. */
export function retentionDaysFrom(raw: string | undefined): number {
  const days = Number(String(raw ?? '').trim())
  return Number.isInteger(days) && days >= 1 && days <= MAX_RETENTION_DAYS ? days : DEFAULT_RETENTION_DAYS
}

export type StoreOptions = {
  /** Days a request is kept after its last history line (DEFAULT_RETENTION_DAYS). */
  retentionDays?: number
  now?: () => number
}

/** Set once every request saved before there was a retention period has a time to go. */
export const CLOCKED_KEY = `${PREFIX}:clocked`
/** Held while a sweep was done lately, so every copy of the server together sweeps once an hour. */
export const SWEPT_KEY = `${PREFIX}:swept`
const SWEEP_EVERY_MS = 60 * 60_000
const SWEEP_BATCH = 200
const SWEEP_MOST = 20_000 // the most index entries looked at in one sweep

// The check and the write as one step in Redis (a script runs alone: nothing else gets in between).
// KEYS: the request, its revision, the index, its history. 1: written; 0: someone else saved first.
/** ARGV: the revision it was made from (or 'new'), the request, its new revision, when it was started, its id, the history entry,
 *  when all of it goes (ms). */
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
redis.call('PEXPIREAT', KEYS[1], ARGV[7])
redis.call('PEXPIREAT', KEYS[2], ARGV[7])
redis.call('PEXPIREAT', KEYS[4], ARGV[7])
return 1`
/** ARGV: the revision it was made from, its id, the history entry, when the history goes (ms). */
export const REMOVE_IF = `
local rev = redis.call('GET', KEYS[2])
if redis.call('EXISTS', KEYS[1]) == 0 then return 0 end
if (rev or '0') ~= ARGV[1] then return 0 end
redis.call('DEL', KEYS[1])
redis.call('DEL', KEYS[2])
redis.call('ZREM', KEYS[3], ARGV[2])
redis.call('RPUSH', KEYS[4], ARGV[3])
redis.call('PEXPIREAT', KEYS[4], ARGV[4])
return 1`

/** Kept in this server's memory (lost on restart). `examples`: synthetic requests to start with. */
export function memoryRequestStore(examples: SavedRequest[] = [], options: StoreOptions = {}): RequestStore {
  const clock = options.now ?? Date.now
  const retentionDays = options.retentionDays ?? DEFAULT_RETENTION_DAYS
  const keep = retentionDays * DAY_MS
  const requests = new Map<string, SavedRequest>()
  const audits = new Map<string, AuditEntry[]>()
  /** When each request, and its history, goes: a period after its last history line. */
  const until = new Map<string, number>()
  const append = (entry: AuditEntry) => {
    audits.set(entry.requestId, [...(audits.get(entry.requestId) ?? []), entry])
    until.set(entry.requestId, clock() + keep)
  }
  for (const r of examples) {
    requests.set(r.id, r)
    append({ at: r.createdAt, requestId: r.id, branch: r.branch, actor: { id: 'example', name: 'Example data' }, action: 'created', status: { to: r.status } })
  }
  /** Before anything is read or written: what has run out of time is gone, as a key is in Upstash. */
  const expire = () => {
    let gone = 0
    const now = clock()
    for (const [id, at] of until) {
      if (at > now) continue
      if (requests.delete(id)) gone += 1
      audits.delete(id)
      until.delete(id)
    }
    return gone
  }
  const copy = <T>(v: T): T => structuredClone(v)
  return {
    kind: 'memory',
    retentionDays,
    async sweep() {
      return expire()
    },
    async list(limit) {
      expire()
      return [...requests.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, limit).map(copy)
    },
    async get(id) {
      expire()
      const r = requests.get(id)
      return r && copy(r)
    },
    // One step each (nothing is awaited between the check and the write).
    async put(request, entry, expect) {
      expire()
      const now = requests.get(request.id)
      if (expect !== undefined && (expect === 'new' ? !!now : !now || revOf(now) !== expect)) return false
      requests.set(request.id, copy(request))
      append(copy(entry))
      return true
    },
    async remove(id, entry, expect) {
      expire()
      const now = requests.get(id)
      if (expect !== undefined && (!now || revOf(now) !== expect)) return false
      requests.delete(id)
      append(copy(entry))
      return true
    },
    async note(entry) {
      expire()
      append(copy(entry))
    },
    async history(id) {
      expire()
      return copy((audits.get(id) ?? []).slice(0, MAX_HISTORY))
    },
  }
}

/** Kept in Upstash Redis, through its REST API. Throws when Upstash can't be reached. */
export function upstashRequestStore(url: string, token: string, options: StoreOptions = {}): RequestStore {
  const clock = options.now ?? Date.now
  const retentionDays = options.retentionDays ?? DEFAULT_RETENTION_DAYS
  const keep = retentionDays * DAY_MS
  /** When what is saved now goes, as Redis takes it (ms). */
  const goes = () => String(clock() + keep)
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
    retentionDays,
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
        const [wrote] = await call([['EVAL', PUT_IF, String(keys.length), ...keys, String(expect), JSON.stringify(request), String(revOf(request)), String(request.createdAt), request.id, JSON.stringify(entry), goes()]])
        return Number(wrote) === 1
      }
      await call(
        [
          ['SET', requestKey(request.id), JSON.stringify(request)],
          ['ZADD', INDEX_KEY, String(request.createdAt), request.id],
          ['RPUSH', auditKey(request.id), JSON.stringify(entry)],
          ['PEXPIREAT', requestKey(request.id), goes()],
          ['PEXPIREAT', auditKey(request.id), goes()],
        ],
        'multi-exec',
      )
      return true
    },
    async remove(id, entry, expect) {
      if (expect !== undefined) {
        const keys = [requestKey(id), revKey(id), INDEX_KEY, auditKey(id)]
        const [wrote] = await call([['EVAL', REMOVE_IF, String(keys.length), ...keys, String(expect), id, JSON.stringify(entry), goes()]])
        return Number(wrote) === 1
      }
      await call(
        [
          ['DEL', requestKey(id)],
          ['ZREM', INDEX_KEY, id],
          ['RPUSH', auditKey(id), JSON.stringify(entry)],
          ['PEXPIREAT', auditKey(id), goes()],
        ],
        'multi-exec',
      )
      return true
    },
    async note(entry) {
      const id = entry.requestId
      // The line, and the time to go counted again from it (as for every history line).
      await call([['RPUSH', auditKey(id), JSON.stringify(entry)], ...[requestKey(id), revKey(id), auditKey(id)].map((key) => ['PEXPIREAT', key, goes()])], 'multi-exec')
    },
    async history(id) {
      const [rows] = await call([['LRANGE', auditKey(id), '0', String(MAX_HISTORY - 1)]])
      return (Array.isArray(rows) ? rows : []).map((row) => parse<AuditEntry>(row)).filter((e): e is AuditEntry => !!e && typeof e.at === 'number')
    },
    async sweep(now = false) {
      // Once an hour between every copy of the server (the key holds for that long).
      if (!now && (await call([['SET', SWEPT_KEY, '1', 'NX', 'PX', String(SWEEP_EVERY_MS)]]))[0] !== 'OK') return 0
      const at = clock()
      // Until every request saved before there was a period has its time, the whole index is gone
      // through once; after that, only the requests started longer ago than the period (one that has
      // gone was started at least that long ago).
      const [clocked] = await call([['GET', CLOCKED_KEY]])
      const upTo = clocked ? String(at - keep) : '+inf'
      let gone = 0
      let seen = 0
      let all = false
      for (let offset = 0; seen < SWEEP_MOST; ) {
        const [found] = await call([['ZRANGE', INDEX_KEY, '-inf', upTo, 'BYSCORE', 'LIMIT', String(offset), String(SWEEP_BATCH), 'WITHSCORES']])
        const flat = Array.isArray(found) ? found : []
        const rows = Array.from({ length: Math.floor(flat.length / 2) }, (_, i) => ({ id: String(flat[2 * i]), started: Number(flat[2 * i + 1]) }))
        all = rows.length < SWEEP_BATCH
        if (!rows.length) break
        seen += rows.length
        const left = (await call(rows.map((r) => ['PTTL', requestKey(r.id)]))).map(Number)
        // Gone already (its time came): only its ID is left, in the index.
        const out = rows.filter((_, i) => left[i] === -2).map((r) => r.id)
        // No time set (saved before there was a period), or one set for a longer period than now.
        const untimed = rows.filter((_, i) => left[i] === -1 || left[i] > keep)
        if (untimed.length) {
          const last = await call(untimed.map((r) => ['LRANGE', auditKey(r.id), '-1', '-1']))
          const commands: string[][] = []
          untimed.forEach((r, i) => {
            const line = last[i]
            const changed = parse<AuditEntry>(Array.isArray(line) ? line[0] : undefined)?.at ?? r.started
            const end = (Number.isFinite(changed) ? changed : r.started) + keep
            if (end <= at) {
              commands.push(['DEL', requestKey(r.id), revKey(r.id), auditKey(r.id)])
              out.push(r.id)
            } else for (const key of [requestKey(r.id), revKey(r.id), auditKey(r.id)]) commands.push(['PEXPIREAT', key, String(end)])
          })
          await call(commands)
        }
        if (out.length) await call([['ZREM', INDEX_KEY, ...out]])
        gone += out.length
        // Those taken out no longer count in the range.
        offset += rows.length - out.length
        if (all) break
      }
      if (all && !clocked) await call([['SET', CLOCKED_KEY, '1']])
      return gone
    },
  }
}

/** Upstash when it is set up; otherwise memory, starting with the synthetic example requests. */
export function requestStoreFromEnv(env: Record<string, string | undefined>): RequestStore {
  const upstash = upstashFromEnv(env)
  const options = { retentionDays: retentionDaysFrom(env.REQUEST_RETENTION_DAYS) }
  return upstash ? upstashRequestStore(upstash.url, upstash.token, options) : memoryRequestStore(seedRequests() as unknown as SavedRequest[], options)
}
