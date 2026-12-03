// Where the staff console's requests are kept, with an append-only history of who did what, when
// (PRD v1.2 §18). The browser never reaches this storage: it goes through the REST API in requests.ts.
//
// In Upstash Redis when it is connected (the same settings as counters.ts), otherwise in this
// server's memory (lost on restart). Keys:
//   assisa:requests:<id>         the request, as JSON
//   assisa:requests:index        sorted set of request ids, by when they were started (every branch's)
//   assisa:requests:branch:<b>   the same for one branch's requests: what that branch's list reads
//   assisa:requests:branches     the branches that have one
//   assisa:requests:branched     set once every request saved before branches had their own is in one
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
// The conversation is never kept (conversation.ts). A request saved before that rule is cleaned the
// first time it is read: its chat, narrative and what was heard are taken out and it is written back
// WITHOUT changing when it expires (in Upstash, CLEAN_IF keeps the key's own remaining time; in
// memory the time is kept apart from the request). Reading never extends the retention period.
//
// Unlike the demo's counters, a request is never quietly kept in memory when Upstash can't be
// reached: the API answers 503, so the console knows it isn't saved and keeps it on screen to retry.

import { withoutConversation } from './conversation.ts'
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

export type ListQuery = { branch?: string; limit: number; from?: string }
/** `next`: where the page after this one starts; none when this is the last. */
export type Page = { requests: SavedRequest[]; next?: string }

/** Where a page starts: requests started at `at` or before, leaving out the first `skip` of those
 *  started exactly at `at` (already on the page before). So a request started while someone pages
 *  through is never shown twice, and none is passed over. */
type Mark = { at: number; skip: number }
const MARK = /^(\d{1,16}(?:\.\d{1,6})?)-(\d{1,6})$/
export const isMark = (from: string) => MARK.test(from)
const readMark = (from: string | undefined): Mark | undefined => {
  const m = from?.match(MARK)
  return m ? { at: Number(m[1]), skip: Number(m[2]) } : undefined
}
/** The mark after a page that ended with `last`: `same` of the page's requests started when it did. */
const markAfter = (before: Mark | undefined, last: number, same: number): string => `${last}-${(before?.at === last ? before.skip : 0) + same}`

/** Which revision a save was made from: a number, or 'new' when there must be no such request yet. */
export type Expect = number | 'new'

/** A stored request's revision (0 for one saved before revisions were kept). */
export const revOf = (r: Record<string, unknown> | undefined): number => (typeof r?.rev === 'number' && Number.isFinite(r.rev) ? r.rev : 0)

export type RequestStore = {
  /** Where they are kept, for the console: `shared` survives restarts, `memory` doesn't. */
  readonly kind: 'shared' | 'memory'
  /** A page of requests, the newest first: one branch's, or (no `branch`) every branch's. `from`:
   *  where the page starts (the `next` of the page before); without it, from the newest. */
  list(query: ListQuery): Promise<Page>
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
/** One branch's requests, by when they were started. */
export const branchKey = (branch: string) => `${PREFIX}:branch:${encodeURIComponent(branch)}`
export const BRANCHES_KEY = `${PREFIX}:branches`
export const BRANCHED_KEY = `${PREFIX}:branched`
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
/** Set once a sweep has gone through the whole index and cleaned every record of its conversation. */
export const CLEANED_KEY = `${PREFIX}:cleaned`
/** Cleaning fixes are sent a few at a time, so one slow or failed call never holds up (or loses) the rest. */
export const CLEAN_CHUNK = 20
const SWEEP_EVERY_MS = 60 * 60_000
const SWEEP_BATCH = 200
const SWEEP_MOST = 20_000 // the most index entries looked at in one sweep

// The check and the write as one step in Redis (a script runs alone: nothing else gets in between).
// KEYS: the request, its revision, the index, its history, its branch's index, the list of branches.
// 1: written; 0: someone else saved first.
/** ARGV: the revision it was made from (or 'new'), the request, its new revision, when it was started, its id, the history entry,
 *  when all of it goes (ms), its branch. */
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
redis.call('ZADD', KEYS[5], ARGV[4], ARGV[5])
redis.call('SADD', KEYS[6], ARGV[8])
redis.call('RPUSH', KEYS[4], ARGV[6])
redis.call('PEXPIREAT', KEYS[1], ARGV[7])
redis.call('PEXPIREAT', KEYS[2], ARGV[7])
redis.call('PEXPIREAT', KEYS[4], ARGV[7])
return 1`
/** A request cleaned of its conversation, written back with the time it had left (a read never extends
 *  it). KEYS: the request. ARGV: the request exactly as it was read, the cleaned request. 1: written;
 *  0: it had changed since it was read (nothing is written; the next read cleans it).
 *  SET ... KEEPTTL keeps the key's own expiry as it is (and none stays none): no time is read and put
 *  back, so there is nothing to get wrong (a time of 0 is not "no expiry"). Needs Redis 6 or later
 *  (Upstash has it). */
export const CLEAN_IF = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'KEEPTTL')
return 1`
/** ARGV: the revision it was made from, its id, the history entry, when the history goes (ms). */
export const REMOVE_IF = `
local rev = redis.call('GET', KEYS[2])
if redis.call('EXISTS', KEYS[1]) == 0 then return 0 end
if (rev or '0') ~= ARGV[1] then return 0 end
redis.call('DEL', KEYS[1])
redis.call('DEL', KEYS[2])
redis.call('ZREM', KEYS[3], ARGV[2])
redis.call('ZREM', KEYS[5], ARGV[2])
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
  /** What is read: without a conversation, and kept that way (its time to go is in `until`, not touched). */
  const cleaned = (r: SavedRequest) => {
    const next = withoutConversation(r)
    if (next !== r) requests.set(r.id, next)
    return next
  }
  return {
    kind: 'memory',
    retentionDays,
    async sweep() {
      return expire()
    },
    async list({ branch, limit, from }) {
      expire()
      const mark = readMark(from)
      // The newest first; started at the same moment, in the order Redis keeps them (by ID, backwards).
      const all = [...requests.values()].filter((r) => branch === undefined || r.branch === branch).sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
      const rest = mark ? all.filter((r) => r.createdAt <= mark.at).filter((r, i) => r.createdAt < mark.at || i >= mark.skip) : all
      const page = rest.slice(0, limit)
      const last = page.at(-1)?.createdAt
      const next = rest.length > page.length && last !== undefined ? markAfter(mark, last, page.filter((r) => r.createdAt === last).length) : undefined
      return { requests: page.map((r) => copy(cleaned(r))), ...(next ? { next } : {}) }
    },
    async get(id) {
      expire()
      const r = requests.get(id)
      return r && copy(cleaned(r))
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
  /** What is read, without a conversation. A request saved before that rule is written back cleaned,
   *  with the time it had left (CLEAN_IF); if that can't be done now it is only returned cleaned, and
   *  cleaned again by the next read. */
  const cleaned = (raw: unknown): { request?: SavedRequest; fix?: string[] } => {
    const request = parse<SavedRequest>(raw)
    if (!request) return {}
    const next = withoutConversation(request)
    return next === request ? { request } : { request: next, fix: ['EVAL', CLEAN_IF, '1', requestKey(request.id), String(raw), JSON.stringify(next)] }
  }
  /** Why a call failed, in a form that can be logged: never a request's content. */
  const reasonOf = (e: unknown) => (e instanceof Error && /^Upstash status \d+$/.test(e.message) ? e.message : e instanceof Error ? e.name : 'error')
  /** Send cleaning fixes in small chunks (CLEAN_CHUNK each). A chunk that fails is logged (how many records, and why, never what
   *  they hold) and the others still go; the records are cleaned again the next time they are read or swept.
   *  True when every chunk went through. */
  const applyFixes = async (fixes: string[][]) => {
    let ok = true
    for (let i = 0; i < fixes.length; i += CLEAN_CHUNK) {
      const chunk = fixes.slice(i, i + CLEAN_CHUNK)
      try {
        await call(chunk)
      } catch (e) {
        ok = false
        console.warn(`[requests] couldn’t clean ${chunk.length} saved request${chunk.length === 1 ? '' : 's'} of their conversation just now (${reasonOf(e)}); they are cleaned when next read or swept`)
      }
    }
    return ok
  }
  /** A sorted set's answer WITHSCORES, as pairs. */
  const pairs = (found: unknown) => {
    const flat = Array.isArray(found) ? found : []
    return Array.from({ length: Math.floor(flat.length / 2) }, (_, i) => ({ id: String(flat[2 * i]), at: Number(flat[2 * i + 1]) }))
  }
  /** Requests saved before each branch had its own index are put into one, once (then a mark is
   *  left, so no copy of the server does it again). Until then a branch's list would miss them. */
  let isBranched = false
  const branched = async () => {
    if (isBranched) return
    if ((await call([['GET', BRANCHED_KEY]]))[0]) return void (isBranched = true)
    for (let offset = 0; ; offset += SWEEP_BATCH) {
      const [found] = await call([['ZRANGE', INDEX_KEY, String(offset), String(offset + SWEEP_BATCH - 1), 'WITHSCORES']])
      const rows = pairs(found)
      if (!rows.length) break
      const [saved] = await call([['MGET', ...rows.map((r) => requestKey(r.id))]])
      const commands: string[][] = []
      rows.forEach((row, i) => {
        const r = parse<SavedRequest>(Array.isArray(saved) ? saved[i] : undefined)
        if (!r || typeof r.branch !== 'string') return
        commands.push(['ZADD', branchKey(r.branch), String(row.at), row.id], ['SADD', BRANCHES_KEY, r.branch])
      })
      if (commands.length) await call(commands)
      if (rows.length < SWEEP_BATCH) break
    }
    await call([['SET', BRANCHED_KEY, '1']])
    isBranched = true
  }
  return {
    kind: 'shared',
    retentionDays,
    async list({ branch, limit, from }) {
      await branched()
      const key = branch === undefined ? INDEX_KEY : branchKey(branch)
      const requests: SavedRequest[] = []
      let mark = readMark(from)
      let next: string | undefined
      // An ID whose request has gone (its time came) may still be in the index until the next sweep:
      // the page is filled from further on, a few times at most.
      for (let round = 0; round < 6 && requests.length < limit; round++) {
        const want = limit - requests.length
        const [found] = await call([['ZRANGE', key, mark ? String(mark.at) : '+inf', '-inf', 'BYSCORE', 'REV', 'LIMIT', String(mark?.skip ?? 0), String(want + 1), 'WITHSCORES']])
        const rows = pairs(found)
        const page = rows.slice(0, want)
        if (!page.length) {
          next = undefined
          break
        }
        const [saved] = await call([['MGET', ...page.map((r) => requestKey(r.id))]])
        const fixes: string[][] = []
        for (const row of Array.isArray(saved) ? saved : []) {
          const { request: r, fix } = cleaned(row)
          if (!r || typeof r.id !== 'string' || (branch !== undefined && r.branch !== branch)) continue
          requests.push(r)
          if (fix) fixes.push(fix)
        }
        await applyFixes(fixes)
        const last = page[page.length - 1].at
        next = markAfter(mark, last, page.filter((r) => r.at === last).length)
        mark = readMark(next)
        if (rows.length <= want) {
          next = undefined
          break
        }
      }
      return { requests, ...(next ? { next } : {}) }
    },
    async get(id) {
      const [row] = await call([['GET', requestKey(id)]])
      const { request, fix } = cleaned(row)
      if (fix) await applyFixes([fix])
      return request
    },
    async put(request, entry, expect) {
      if (expect !== undefined) {
        const keys = [requestKey(request.id), revKey(request.id), INDEX_KEY, auditKey(request.id), branchKey(request.branch), BRANCHES_KEY]
        const [wrote] = await call([['EVAL', PUT_IF, String(keys.length), ...keys, String(expect), JSON.stringify(request), String(revOf(request)), String(request.createdAt), request.id, JSON.stringify(entry), goes(), request.branch]])
        return Number(wrote) === 1
      }
      await call(
        [
          ['SET', requestKey(request.id), JSON.stringify(request)],
          ['ZADD', INDEX_KEY, String(request.createdAt), request.id],
          ['ZADD', branchKey(request.branch), String(request.createdAt), request.id],
          ['SADD', BRANCHES_KEY, request.branch],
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
        const keys = [requestKey(id), revKey(id), INDEX_KEY, auditKey(id), branchKey(entry.branch)]
        const [wrote] = await call([['EVAL', REMOVE_IF, String(keys.length), ...keys, String(expect), id, JSON.stringify(entry), goes()]])
        return Number(wrote) === 1
      }
      await call(
        [
          ['DEL', requestKey(id)],
          ['ZREM', INDEX_KEY, id],
          ['ZREM', branchKey(entry.branch), id],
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
      await branched()
      const [clocked, branches, tidy] = await call([['GET', CLOCKED_KEY], ['SMEMBERS', BRANCHES_KEY], ['GET', CLEANED_KEY]])
      // Until every record has been cleaned of any conversation it was saved with (once, whether or not anyone
      // opens it), the whole index is gone through, not only the old part. Cleaning never changes when a record expires.
      const upTo = clocked && tidy ? String(at - keep) : '+inf'
      let cleanFailed = false
      let gone = 0
      let seen = 0
      let all = false
      // Paged by score (the time each was started), never by offset: if a record is removed while the sweep runs,
      // an offset would slide past the next one. Each page starts at the last score reached (included, because
      // several records can share one score) and skips the IDs already done at that score, so none is skipped.
      let from = '-inf'
      let doneAtFrom = new Set<string>()
      for (; seen < SWEEP_MOST; ) {
        const wanted = SWEEP_BATCH + doneAtFrom.size
        const [found] = await call([['ZRANGE', INDEX_KEY, from, upTo, 'BYSCORE', 'LIMIT', '0', String(wanted), 'WITHSCORES']])
        const fetched = pairs(found)
        all = fetched.length < wanted
        const rows = fetched.filter((r) => !doneAtFrom.has(r.id)).map((r) => ({ id: r.id, started: r.at }))
        if (!rows.length) break
        const reached = String(rows[rows.length - 1].started)
        doneAtFrom = new Set([...(reached === from ? doneAtFrom : []), ...rows.filter((r) => String(r.started) === reached).map((r) => r.id)])
        from = reached
        seen += rows.length
        if (!tidy) {
          const [saved] = await call([['MGET', ...rows.map((r) => requestKey(r.id))]])
          const fixes = (Array.isArray(saved) ? saved : []).flatMap((raw) => {
            const { fix } = cleaned(raw)
            return fix ? [fix] : []
          })
          if (!(await applyFixes(fixes))) cleanFailed = true
        }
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
        if (all) break
      }
      // Then each branch's own index: an ID whose request has gone is taken out of it too.
      for (const branch of Array.isArray(branches) ? branches.map(String) : []) {
        for (let offset = 0, seen = 0; seen < SWEEP_MOST; ) {
          const [ids] = await call([['ZRANGE', branchKey(branch), '-inf', upTo, 'BYSCORE', 'LIMIT', String(offset), String(SWEEP_BATCH)]])
          const found = Array.isArray(ids) ? ids.map(String) : []
          if (!found.length) break
          seen += found.length
          const left = (await call(found.map((id) => ['PTTL', requestKey(id)]))).map(Number)
          const out = found.filter((_, i) => left[i] === -2)
          if (out.length) await call([['ZREM', branchKey(branch), ...out]])
          offset += found.length - out.length
          if (found.length < SWEEP_BATCH) break
        }
      }
      if (all && !clocked) await call([['SET', CLOCKED_KEY, '1']])
      // Every record seen and cleaned: from now on a sweep only looks at the old ones (new saves hold no conversation).
      if (all && !tidy && !cleanFailed) await call([['SET', CLEANED_KEY, '1']])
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
