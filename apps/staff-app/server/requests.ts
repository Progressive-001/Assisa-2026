// The staff console's saved requests: a small REST API (PRD v1.2 §19: the browser talks to a
// documented service, never to the database).
//
//   GET    /api/requests?limit&from → { requests, storage, next? }  your branch's requests, newest
//                                    first, a page at a time (a manager's: every branch's). `next`:
//                                    where the page after starts (send it back as `from`); none
//                                    when that was the last. Every request can be reached this way
//   POST   /api/requests            { request } → 201 { request }   a new request
//   GET    /api/requests/:id        → { request }
//   PATCH  /api/requests/:id        { change, was? } → { request }   only the parts that changed (never
//                                    the case file: cases.ts is its only writer; audit lines are merged).
//                                    `was`: for each part, the mark (stamp.ts) of what the screen thought
//                                    the server had; if that part changed on another screen meanwhile,
//                                    409 { stale: true, fields, request } and nothing is saved: the
//                                    screen merges with `request` and sends again (saved.ts)
//   DELETE /api/requests/:id        → { ok }   a draft only; its history stays
//   POST   /api/requests/:id/identity  { state: 'verified' | 'not-verified' | 'unavailable' } → { request }
//                                    the ID check, recorded by the signed-in staff member: the
//                                    server writes its result, its reference, who and when
//   GET    /api/requests/:id/audit  → { entries }  who did what, when (field names, never values)
//   GET    /api/requests/:id/export → a JSON document: everything held on the request (the request
//                                    itself and its history), for a customer who asks for their data.
//                                    There is no conversation in it: none is kept (conversation.ts)
//   POST   /api/requests/:id/erase  → { ok }   the request is deleted, with every detail of the
//                                    customer in it (a customer asked for their data to be deleted)
//
// Who may use it: the staff console only (requestsAccess in voiceProxy.ts decides). Demo guests
// ("Try the demo") never read or write staff requests. With staff accounts (STAFF_ACCOUNTS), the
// signed-in staff member; without them, the demo sign-in, behind STAFF_PASSCODE, or with no passcode
// set, from this machine only. Staff see and change their own branch's requests, managers every
// branch's (canSeeBranch). Every change is checked against the request's shape: unknown fields are
// refused.
//
// The branch kiosk's tablet has a limited session (staffAuth.ts). It may start a form, and read,
// save or discard only a form it started itself, and only for a while after starting it
// (KIOSK_OPEN_MS). It can't list requests, open anyone else's, or read a request's history. The
// server marks a kiosk's form itself (`channel`, `kiosk`): a screen can't.
//
// Who made a request is the server's to say, never a screen's (maker-checker, cases.ts):
//   · `makers`: everyone who started the request, recorded its ID check, or changed its details or
//     its ID check's notes, by the account they were signed in with. Kept by the server with every
//     write; a screen can't set, shorten or clear it;
//   · `channel: 'kiosk'` is set only for a form started by the kiosk's own limited session. With
//     staff accounts, a staff member's session can't mark a request as "from the kiosk";
//   · "ID verified" comes only from POST …/identity (below).
//
// The record can't be rewritten from a screen:
//   · a status only moves forward (NEXT_STATUS): nothing goes back to a draft, so nothing that was
//     sent, printed or logged can be discarded;
//   · the audit trail only grows. A line already saved is never changed or dropped; a new line is
//     saved with the name of whoever is signed in (a name a screen sends is ignored, apart from the
//     few labels that aren't people: "Customer", "Assisa"…), and with who saved it and when;
//   · the ID check is recorded only by POST …/identity. A save can't mark anyone verified, change the
//     check's reference, or say who did it; a new request always starts "not checked".
//
// A person's right to their data (export, erase): a manager only, and only for a request of the
// manager's own branch (a manager may read every branch's requests; taking a copy away or deleting
// one is for the branch that holds it). Never the kiosk. Each is a line in the request's history:
// who did it and when, and nothing of what was copied or deleted. After a deletion the request is
// gone from storage; its history stays one retention period more, as the record that it was done.
//
// The conversation is never kept (conversation.ts): whatever a screen sends, `chat` is saved as [],
// `narrative` as '', an answer's `heard` is dropped, and an audit line keeps who, what and when, not
// its detail. The request's shape stays valid, so old and new screens both work.
//
// Nothing is kept for ever: a request and its history go REQUEST_RETENTION_DAYS after the last thing
// recorded in its history (requestStore.ts). The history holds who did what and the NAMES of what
// changed, never a customer's details, and goes with the request.
//
// No lost updates: every write goes through requestWrites.ts (saved only if nobody else saved in
// between, else redone on top of theirs), and each saved request carries its revision (`rev`).

import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { STAFF, WORKFLOW } from '../src/data/workflow.ts'
import { canSeeBranch, type StaffRole } from '../src/features/staff/access.ts'
import { auditKey } from '../src/features/request/mergeAudit.ts'
import type { AuditEvent } from '../src/types.ts'
import { stampOf } from '../src/features/request/stamp.ts'
import { json, readBody } from './http.ts'
import { CONVERSATION_PARTS, ID_CHECK_ACTION, knownAction, SERVER_ACTIONS, withoutConversation } from './conversation.ts'
import { isMark, type AuditEntry, type RequestStore, type SavedRequest } from './requestStore.ts'
import { update, type Step } from './requestWrites.ts'

export const MAX_BODY = 512 * 1024 // a long conversation is well under this
/** Requests in one page of the list, unless `limit` asks for another number (1 to MAX_PAGE). */
export const PAGE = 200
export const MAX_PAGE = 500

/** When this copy of the server last asked the storage to tidy up after requests whose time came. */
const sweptAt = new WeakMap<RequestStore, number>()
const SWEEP_AFTER_MS = 10 * 60_000
/** Tidy up after requests whose retention period has ended (requestStore.ts), now and then, as the
 *  console is used. The requests themselves are gone when their time comes, whether or not this
 *  runs; a failure here never stops the console. */
async function tidy(store: RequestStore, now = Date.now()) {
  if (now - (sweptAt.get(store) ?? 0) < SWEEP_AFTER_MS) return
  sweptAt.set(store, now)
  await store.sweep().catch((e: unknown) => console.error(`[requests] sweep failed: ${e instanceof Error ? e.message : String(e)}`))
}

/** The staff member making the call: who they are, their branch, and what they may see. */
export type Actor = { id: string; name: string; branch: string; access?: StaffRole }

export type Access = {
  /** "Try the demo": never allowed here. */
  guest: boolean
  /** A staff session; or, with the demo sign-in, the passcode (or this machine, with none set). */
  allowed: boolean
  /** Who is signed in, when known. */
  actor?: Actor
  /** What is needed when not allowed ("Staff sign-in needed"). */
  needed?: string
  /** The branch kiosk's limited session (its mark, staffSession.ts): only the form it is filling in. */
  kiosk?: string
  /** Real staff accounts are set up (STAFF_ACCOUNTS): who is signed in is known for certain. Without
   *  them (the demo sign-in, practice mode) the screen says who it is, and where it is running. */
  accounts?: boolean
}

/** How long after starting a form the kiosk that started it may still read and save it: a long
 *  conversation, and Assisa's look into the complaint, with room to spare. After that it is the
 *  desk's alone. */
export const KIOSK_OPEN_MS = 2 * 60 * 60_000

/** What a kiosk session is told when it asks for anything else. */
export const KIOSK_ONLY = 'The kiosk can only work on the form it is filling in'

/** This kiosk session started the request, not long ago. */
export function openToKiosk(request: Record<string, unknown>, kiosk: string, now = Date.now()): boolean {
  const mark = request.kiosk
  return plain(mark) && mark.session === kiosk && typeof mark.at === 'number' && now - mark.at <= KIOSK_OPEN_MS && now >= mark.at - 60_000
}

/** May this person (or this kiosk) see and change the request? Staff: their branch's (a manager:
 *  every branch's). A kiosk: only the form it started itself. */
export function mayOpen(access: Access, request: Record<string, unknown>, now = Date.now()): boolean {
  const actor = access.actor
  if (!actor || typeof request.branch !== 'string' || !canSeeBranch(actor, request.branch)) return false
  return access.kiosk === undefined || (request.branch === actor.branch && openToKiosk(request, access.kiosk, now))
}

/** With the demo sign-in (no staff accounts): which of the demo staff the console says is signed in. */
export function demoActorOf(req: IncomingMessage): Actor | undefined {
  const id = req.headers['x-assisa-staff-id']
  const staff = typeof id === 'string' ? STAFF.find((s) => s.id === id) : undefined
  return staff && { id: staff.id, name: staff.name, branch: staff.branch, access: staff.access }
}

// ── The request's shape ──
// Each check returns what is wrong (with where), or null.

type Check = (v: unknown, at: string) => string | null

const plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (max: number): Check => (v, at) => (typeof v === 'string' && v.length <= max ? null : `${at} must be text of at most ${max} characters`)
const number: Check = (v, at) => (typeof v === 'number' && Number.isFinite(v) ? null : `${at} must be a number`)
const flag: Check = (v, at) => (typeof v === 'boolean' ? null : `${at} must be true or false`)
const oneOf = (...options: string[]): Check => (v, at) => (typeof v === 'string' && options.includes(v) ? null : `${at} must be one of: ${options.join(', ')}`)
const orNull = (check: Check): Check => (v, at) => (v === null ? null : check(v, at))
const list = (max: number, item: Check): Check => (v, at) => {
  if (!Array.isArray(v)) return `${at} must be a list`
  if (v.length > max) return `${at} has more than ${max} items`
  for (let i = 0; i < v.length; i++) {
    const wrong = item(v[i], `${at}[${i}]`)
    if (wrong) return wrong
  }
  return null
}
const shape = (fields: Record<string, Check>, required: string[] = []): Check => (v, at) => {
  if (!plain(v)) return `${at} must be an object`
  for (const key of Object.keys(v)) {
    if (!(key in fields)) return `Unknown field: ${at}.${key}`
    const wrong = fields[key](v[key], `${at}.${key}`)
    if (wrong) return wrong
  }
  const missing = required.find((key) => !(key in v))
  return missing ? `${at}.${missing} is missing` : null
}

/** The complaint form's details. A request on another form is checked against that form's own. */
export const FIELD_KEYS = new Set(WORKFLOW.fields.map((f) => f.key))
const fieldValue = shape(
  {
    value: text(4000),
    source: oneOf('customer', 'ai-inferred', 'staff', 'system'),
    confidence: number,
    heard: text(1000),
    checked: flag,
    skipped: flag,
    verified: flag,
    corrected: flag,
    title: text(60),
    by: text(80),
    at: number,
  },
  ['value', 'source', 'at'],
)
const valuesOf = (keys: Set<string>): Check => (v, at) => {
  if (!plain(v)) return `${at} must be an object`
  for (const key of Object.keys(v)) {
    if (!keys.has(key)) return `Unknown field: ${at}.${key}`
    const wrong = fieldValue(v[key], `${at}.${key}`)
    if (wrong) return wrong
  }
  return null
}
const STATUSES = ['draft', 'pending', 'submitted', 'rejected', 'failed', 'printed']

/** After the form: what Assisa checked and did about a complaint (src/types.ts, CaseFile). Bounded:
 *  a case has a handful of checks, and its facts are short. A card is kept by its last 4 digits only. */
const CHECK_KINDS = ['account', 'statement', 'network', 'atm-log', 'duplicate', 'card', 'refund', 'ticket']
const OUTCOMES = ['refund-ready', 'refunded', 'already-back', 'went-through', 'dispute-raised', 'card-blocked', 'not-found', 'with-staff']
const last4: Check = (v, at) => (typeof v === 'string' && /^\d{4}$/.test(v) ? null : `${at} must be the last 4 digits`)
const caseFile = shape(
  {
    ticket: text(60),
    state: oneOf('checking', 'approval', 'done', 'staff'),
    checks: list(24, shape({ kind: oneOf(...CHECK_KINDS), state: oneOf('checking', 'done', 'problem'), fact: text(400), at: number }, ['kind', 'state', 'at'])),
    outcome: oneOf(...OUTCOMES),
    txn: shape(
      { id: text(80), amount: number, at: number, channel: text(60), to: text(120), toBank: text(80), sessionId: text(60), network: oneOf('credited', 'failed', 'failed-refunded', 'no-answer'), atm: text(60) },
      ['id', 'amount', 'at', 'channel'],
    ),
    action: shape(
      { kind: oneOf('refund', 'reverse-duplicate', 'block-card', 'dispute'), amount: number, byAssisa: flag, approvedBy: text(80), declinedBy: text(80), at: number, ref: text(80), card: last4 },
      ['kind', 'byAssisa'],
    ),
    due: number,
    reason: text(400),
    startedAt: number,
    doneAt: number,
  },
  ['state', 'checks', 'startedAt'],
)

/** Every part of a request that is saved, and what it may hold. `pending` (a message Assisa is still
 *  reading) is never saved. */
const FIELDS: Record<string, Check> = {
  id: (v, at) => (typeof v === 'string' && /^AR-[A-Z0-9]{3,12}$/.test(v) ? null : `${at} must look like AR-XXXXXX`),
  /** The complaint form, or a form the institution published (forms.ts). */
  workflowId: (v, at) => (typeof v === 'string' && /^[a-z0-9-]{3,60}$/.test(v) ? null : `${at} must be a form's ID`),
  branch: text(80),
  staffName: text(80),
  createdAt: number,
  status: oneOf(...STATUSES),
  phase: oneOf('greet', 'name', 'identity', 'other', 'story', 'ask', 'staff', 'readback', 'correct', 'confirmed', 'closed'),
  asking: orNull(shape({ key: text(40), mode: oneOf('ask', 'check'), tries: number, fix: flag, resume: oneOf('story', 'name'), unsure: flag, prefill: text(200), misses: number }, ['key', 'mode'])),
  chat: list(1000, shape({ id: number, from: oneOf('assistant', 'customer'), text: text(4000), at: number, readback: flag, caseCard: flag }, ['id', 'from', 'text', 'at'])),
  otherService: text(400),
  staffChecks: list(50, shape({ key: text(40), said: text(400), at: number }, ['key', 'at'])),
  notice: orNull(shape({ choice: oneOf('voice-or-text', 'text-touch', 'staff-assisted'), at: number }, ['choice', 'at'])),
  identity: shape(
    { state: oneOf('not-checked', 'verified', 'not-verified', 'unavailable', 'needs-review'), ref: text(120), at: number, by: text(80), bankName: text(200), disputedName: text(200), disputes: number },
    ['state'],
  ),
  narrative: text(20000),
  unclearHeard: number,
  quarantined: number,
  values: valuesOf(FIELD_KEYS),
  version: number,
  confirmedVersion: orNull(number),
  handoff: oneOf('sandbox', 'print'),
  /** The language Assisa speaks in this conversation: English, or Nigerian Pidgin. */
  language: oneOf('en', 'pcm'),
  /** Filled in at the branch kiosk, and the staff member the customer chose. */
  channel: oneOf('kiosk'),
  assignedTo: text(80),
  idempotencyKey: text(100),
  reference: text(120),
  referenceSource: oneOf('sandbox', 'staff'),
  reason: text(1000),
  audit: list(3000, shape({ at: number, actor: text(80), action: text(200), detail: text(1000), by: text(80), saved: number }, ['at', 'actor', 'action'])),
  /** A synthetic example request (local use without storage). */
  example: flag,
  /** After the customer confirmed a complaint: what Assisa checked and did about it. */
  caseFile,
  /** Its revision: set by the server with every save (requestStore.ts), whatever a screen sends. */
  rev: number,
  /** Started by a kiosk's limited session: which one, and when. Set by the server, never by a screen. */
  kiosk: shape({ session: text(60), at: number }, ['session', 'at']),
  /** Who made or prepared it (their accounts): none of them may approve its refund (cases.ts). Kept
   *  by the server, never by a screen. */
  makers: list(200, text(200)),
}
const REQUIRED = ['id', 'workflowId', 'branch', 'staffName', 'createdAt', 'status', 'phase', 'asking', 'chat', 'notice', 'identity', 'narrative', 'quarantined', 'values', 'version', 'confirmedVersion', 'handoff', 'idempotencyKey', 'audit']
/** Set when the request is started, never changed after. */
const FIXED = new Set(['id', 'workflowId', 'branch', 'staffName', 'createdAt', 'idempotencyKey', 'example', 'channel'])
/** May be cleared by a change (sent as null). The others that allow null keep it as a value. */
const CLEARABLE = new Set(['otherService', 'staffChecks', 'unclearHeard', 'reference', 'referenceSource', 'reason'])

type Checked<T> = { ok: true; value: T } | { ok: false; error: string }

/** What a request may hold, with the details of its own form. */
const fieldsFor = (keys: Set<string>): Record<string, Check> => (keys === FIELD_KEYS ? FIELDS : { ...FIELDS, values: valuesOf(keys) })

/** A whole new request. `keys`: its form's details (the complaint form's by default). */
export function checkNew(body: unknown, keys: Set<string> = FIELD_KEYS): Checked<SavedRequest> {
  if (!plain(body)) return { ok: false, error: 'The request must be an object' }
  const wrong = shape(fieldsFor(keys), REQUIRED)(body, 'request')
  return wrong ? { ok: false, error: wrong } : { ok: true, value: body as SavedRequest }
}

/** A change to a request: only the parts that changed (null clears an optional one). */
export function checkChange(body: unknown, details: Set<string> = FIELD_KEYS): Checked<Record<string, unknown>> {
  if (!plain(body)) return { ok: false, error: 'The change must be an object' }
  const fields = fieldsFor(details)
  const keys = Object.keys(body)
  if (!keys.length) return { ok: false, error: 'Nothing to change' }
  for (const key of keys) {
    if (!(key in fields)) return { ok: false, error: `Unknown field: change.${key}` }
    if (FIXED.has(key)) return { ok: false, error: `change.${key} can’t be changed` }
    if (body[key] === null && CLEARABLE.has(key)) continue
    const wrong = fields[key](body[key], `change.${key}`)
    if (wrong) return { ok: false, error: wrong }
  }
  return { ok: true, value: body }
}

/** Only the server writes these: a save from a screen never changes them, whatever it sends. */
const SERVER_ONLY = new Set(['caseFile', 'rev', 'kiosk', 'makers'])

/** The request's makers, with `id` among them. */
export function withMaker<R extends Record<string, unknown>>(request: R, id: string): R {
  const makers = Array.isArray(request.makers) ? (request.makers as unknown[]).filter((m): m is string => typeof m === 'string') : []
  return makers.includes(id) ? request : { ...request, makers: [...makers, id] }
}
/** A change that makes whoever saved it one of the request's makers: the form's details, or the
 *  notes on its ID check. */
export const preparing = (fields: readonly string[] = []) => fields.some((f) => f === 'identity' || f.startsWith('values.'))
/** Merged by the server, never replaced: not checked against what the screen thought it had. */
const MERGED = new Set(['audit', 'identity'])

// ── A status only moves forward ──

/** Where a request may go from each status, in one save (a screen may have taken two steps since it
 *  last saved: sent, then acknowledged). Nothing goes back to a draft, and a request the bank has
 *  acknowledged or declined stays as it is. */
export const NEXT_STATUS: Record<string, readonly string[]> = {
  draft: ['pending', 'printed', 'submitted', 'rejected', 'failed'],
  pending: ['submitted', 'rejected', 'failed', 'printed'],
  failed: ['pending', 'printed', 'submitted', 'rejected'],
  printed: ['submitted'],
  submitted: [],
  rejected: [],
}
export const mayMove = (from: string, to: string) => from === to || (NEXT_STATUS[from] ?? []).includes(to)
const STATUS_WORDS: Record<string, string> = { draft: 'a draft', pending: 'pending', submitted: 'submitted', rejected: 'declined', failed: 'not sent', printed: 'printed' }
const statusWords = (s: string) => STATUS_WORDS[s] ?? s

// ── The audit trail only grows, and the server says who ──

/** Who wrote a line when it isn't a person: the conversation's own narration. Any other name a
 *  screen sends is replaced by the signed-in person's. */
const NARRATORS = new Set(['Customer', 'Assisa', 'Assisa assistant', 'System', 'Kiosk', 'Bank identity check (mock)', 'Bank system', 'Complaints system (pretend bank)'])
/** What the audit line of a recorded ID check says (conversation.ts). */
export { ID_CHECK_ACTION }

/** Who is saving: the signed-in person, or the kiosk's tablet. */
export type Writer = { name: string; kiosk?: boolean; /** The labels of the request's own form: the only details a line's action may name. */ labels?: ReadonlySet<string> }

/** The audit trail with a screen's new lines added. Lines already saved stay exactly as they are (a
 *  screen can't change or drop one); each new line gets the signed-in person's name unless it is
 *  narration, who saved it and when; a line only the server may write is left out. In time order. */
export function addAuditLines(stored: readonly AuditEvent[], sent: readonly AuditEvent[], writer: Writer, now = Date.now()): AuditEvent[] {
  const seen = new Set(stored.map(auditKey))
  const by = writer.kiosk ? 'Kiosk' : writer.name
  const added: AuditEvent[] = []
  for (const line of sent) {
    if (SERVER_ACTIONS.has(line.action)) continue
    // What it did is one of the known names, never free text (conversation.ts); the same line is the same line either way.
    const action = knownAction(line.action, writer.labels)
    const key = auditKey({ at: line.at, action })
    if (seen.has(key)) continue
    seen.add(key)
    // A line from a screen never keeps its detail: that is where values and free text went (conversation.ts).
    added.push({ at: line.at, actor: NARRATORS.has(line.actor) ? line.actor : by, action, by, saved: now })
  }
  if (!added.length) return stored as AuditEvent[]
  return [...stored, ...added].map((line, i) => ({ line, i })).sort((a, b) => a.line.at - b.line.at || a.i - b.i).map((x) => x.line)
}

// ── The ID check is the server's record ──

const ID_RESULTS = ['verified', 'not-verified', 'unavailable'] as const
const ID_WORDS: Record<(typeof ID_RESULTS)[number], string> = { verified: 'Verified', 'not-verified': 'Not verified', unavailable: 'Check unavailable' }
/** The check passed ("needs review": passed, but the customer disputes the name on the bank's record). */
const passed = (state: unknown) => state === 'verified' || state === 'needs-review'
/** The parts of the ID check a conversation may change: the name on the bank's record and a dispute about it. */
const IDENTITY_NOTES = ['bankName', 'disputedName', 'disputes']
/** The server's own reference for a recorded check (nothing of the customer's is in it). */
const newIdRef = () => `IDV-${randomBytes(5).toString('hex').toUpperCase()}`

/** The ID check after a save: its result, reference, time and who recorded it stay as the server
 *  has them. A save may only note a dispute about the name (verified ↔ needs review, by staff, once
 *  the check has passed), and the name on the bank's record. */
function keepIdentity(stored: unknown, sent: unknown, writer: Writer): Record<string, unknown> {
  const was = plain(stored) ? stored : { state: 'not-checked' }
  const now = plain(sent) ? sent : {}
  const next: Record<string, unknown> = { ...was }
  if (!writer.kiosk && passed(was.state) && passed(now.state)) next.state = now.state
  for (const key of IDENTITY_NOTES) {
    if (key in now) next[key] = now[key]
    else delete next[key]
  }
  return next
}

/** What a stale save is told (shown to staff only if merging by itself didn't work). */
export const CHANGED_ELSEWHERE = 'This request was changed on another screen. Please try again'

/** Apply a checked change, as `writer`. The case file is never changed by a save (only cases.ts
 *  writes it); the audit trail only grows (a line the server added, a decision made elsewhere, stays
 *  even when the screen saving hadn't seen it yet); and the ID check stays the server's record. */
export function applyChange(request: SavedRequest, change: Record<string, unknown>, writer: Writer, now = Date.now()): SavedRequest {
  const next: SavedRequest = { ...request }
  for (const [key, value] of Object.entries(change)) {
    if (SERVER_ONLY.has(key)) continue
    if (key === 'audit') next.audit = addAuditLines(Array.isArray(request.audit) ? (request.audit as AuditEvent[]) : [], value as AuditEvent[], writer, now)
    else if (key === 'identity') next.identity = keepIdentity(request.identity, value, writer)
    else if (value === null && CLEARABLE.has(key)) delete next[key]
    else next[key] = value
  }
  return next
}

/** Bookkeeping that changes with everything else; not worth a line in the history. */
const QUIET = new Set(['version', 'audit', 'status', 'rev', 'kiosk', 'makers'])

/** The NAMES of what changed (never the values): `amount` as `values.amount`, the rest by name. */
export function changedFields(before: Record<string, unknown>, after: Record<string, unknown>): string[] {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const names: string[] = []
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (QUIET.has(key)) continue
    if (key === 'values') {
      const a = plain(before.values) ? before.values : {}
      const b = plain(after.values) ? after.values : {}
      for (const field of new Set([...Object.keys(a), ...Object.keys(b)])) if (!same(a[field], b[field])) names.push(`values.${field}`)
    } else if (!same(before[key], after[key])) names.push(key)
  }
  return names
}

// ── The API ──

const ROUTE = /^\/api\/requests(?:\/([^/]+))?(\/audit|\/identity|\/export|\/erase)?\/?$/

/** What a staff member who isn't a manager is told about a copy or a deletion. */
export const MANAGER_ONLY = 'Only a manager can do this'
/** And a manager at another branch. */
export const OWN_BRANCH_ONLY = 'Only a manager at this request’s branch can do this'
const DAY_MS = 24 * 60 * 60_000

/** Everything held on a request, as a document a person can read: the request as it is stored (the
 *  form's details, the conversation, the checks, Assisa's case, its audit trail) and its history. */
export function exportOf(request: SavedRequest, history: readonly AuditEntry[], by: { name: string }, at: number, retentionDays: number) {
  return {
    about: `Everything Assisa holds on request ${request.id}. The conversation is not kept, so it is not here`,
    exported: { at: new Date(at).toISOString(), by: by.name },
    kept: { days: retentionDays, until: new Date(at + retentionDays * DAY_MS).toISOString(), note: 'Deleted this many days after the last thing recorded in its history' },
    times: 'Times inside "request" and "history" are milliseconds since 1 January 1970, UTC',
    // Never a conversation: the server does not keep one (conversation.ts).
    request: withoutConversation(request),
    history,
  }
}

/** Handles /api/requests…; false when the address isn't one of its own. */
export function isRequestsPath(url: string) {
  return ROUTE.test(url)
}

/** A form's details, by its ID: the complaint form's, or a published form's (`forNew`: only a form
 *  new requests may use; otherwise a retired one too, for requests already on it). */
export type FormKeys = (id: string, forNew: boolean) => Promise<Set<string> | undefined>
/** The labels of a form's details (what an audit line may name). */
export type FormLabels = (id: string) => Promise<ReadonlySet<string>>
const COMPLAINT_LABELS: ReadonlySet<string> = new Set(WORKFLOW.fields.map((f) => f.label))
const complaintLabels: FormLabels = async () => COMPLAINT_LABELS
const complaintOnly: FormKeys = async (id) => (id === WORKFLOW.id ? FIELD_KEYS : undefined)

export async function handleRequests(store: RequestStore, access: Access, req: IncomingMessage, res: ServerResponse, url: string, formKeys: FormKeys = complaintOnly, formLabels: FormLabels = complaintLabels): Promise<void> {
  res.setHeader('Cache-Control', 'no-store')
  const route = url.match(ROUTE)
  if (!route) return json(res, 404, { error: 'Not found' })
  if (access.guest) return json(res, 403, { error: 'The demo doesn’t use saved requests' })
  if (!access.allowed) return json(res, 401, { error: access.needed ?? 'Staff sign-in needed' })
  const actor = access.actor
  if (!actor) return json(res, 401, { error: 'Sign in to the staff console first' })
  const who = { id: actor.id, name: actor.name }
  /** Who wrote it, for the history: the signed-in person; from the kiosk's tablet, marked so. */
  const by = { actor: who, ...(access.kiosk ? { kiosk: true } : {}) }
  const writer: Writer = { name: actor.name, kiosk: access.kiosk !== undefined }
  const sees = (branch: unknown) => typeof branch === 'string' && canSeeBranch(actor, branch)
  /** A request this person, or this kiosk, may open. */
  const mine = (r: SavedRequest | undefined): r is SavedRequest => !!r && mayOpen(access, r)
  const id = route[1] ? decodeURIComponent(route[1]) : undefined
  const method = req.method ?? 'GET'

  const body = async (): Promise<unknown> => {
    // Said to be too large: answered before reading it (a body that grows past the limit is cut off).
    if (Number(req.headers['content-length']) > MAX_BODY) throw new BadInput(413, 'Too large')
    const raw = await readBody(req, MAX_BODY).catch(() => undefined)
    if (raw === undefined) throw new BadInput(413, 'Too large')
    try {
      return JSON.parse(raw.toString('utf8') || 'null')
    } catch {
      throw new BadInput(400, 'Not valid JSON')
    }
  }
  /** A request this person may see, or nothing (another branch's is "not found", not "forbidden"). */
  const own = async (id: string) => {
    const r = await store.get(id)
    return mine(r) ? r : undefined
  }
  type Answer = { status: number; body: Record<string, unknown> }
  const answer = (status: number, body: Record<string, unknown>): Step<Answer> => ({ stop: { status, body } })

  try {
    if (!id) {
      if (method === 'GET') {
        // The kiosk never reads the branch's requests.
        if (access.kiosk) return json(res, 403, { error: KIOSK_ONLY })
        const asked = new URL(req.url ?? '', 'http://local').searchParams
        const from = asked.get('from') ?? undefined
        if (from !== undefined && !isMark(from)) return json(res, 400, { error: 'from must be the next of the page before' })
        const size = Number(asked.get('limit') ?? PAGE)
        if (!Number.isInteger(size) || size < 1) return json(res, 400, { error: `limit must be a whole number from 1 to ${MAX_PAGE}` })
        await tidy(store)
        // A branch's own list (a manager's: every branch's), so one busy branch never pushes another's
        // requests out of reach; older ones come a page at a time.
        const page = await store.list({ ...(actor.access === 'manager' ? {} : { branch: actor.branch }), limit: Math.min(size, MAX_PAGE), ...(from ? { from } : {}) })
        return json(res, 200, { requests: page.requests.filter((r) => sees(r.branch)), storage: store.kind, ...(page.next ? { next: page.next } : {}) })
      }
      if (method === 'POST') {
        const given = await body()
        const draft = plain(given) && plain(given.request) ? given.request : undefined
        const keys = typeof draft?.workflowId === 'string' ? await formKeys(draft.workflowId, true) : FIELD_KEYS
        if (!keys) return json(res, 400, { error: 'This form isn’t published' })
        const checked = checkNew(draft, keys)
        if (!checked.ok) return json(res, 400, { error: checked.error })
        // The case file has one writer, the server (cases.ts, after its own checks at the bank): a
        // new request never arrives with one, whatever the browser sends. Without this, a request
        // could be saved with "a refund prepared" already in it, and then approved.
        const { caseFile: _never, rev: _rev, kiosk: _kiosk, makers: _makers, ...request } = checked.value as SavedRequest & { caseFile?: unknown }
        if (!sees(request.branch) || (access.kiosk && request.branch !== actor.branch)) return json(res, 403, { error: 'Requests can only be started for your own branch' })
        // Started at the kiosk: the server says so (which kiosk session, and when), whatever was sent.
        // With staff accounts, nobody else can: a staff member's own request is never "from the kiosk"
        // (where the customer fills it in alone), however it is marked.
        if (access.kiosk) Object.assign(request, { channel: 'kiosk', kiosk: { session: access.kiosk, at: Date.now() } })
        else if (access.accounts) delete request.channel
        // Whoever is signed in made it (the kiosk's tablet: the account it was started with).
        Object.assign(request, { makers: [actor.id] })
        // Who started it is whoever is signed in; nobody's ID is checked yet (only POST …/identity
        // records that); and its first audit lines are saved under the signed-in person's name.
        Object.assign(request, { staffName: actor.name, identity: { state: 'not-checked' }, audit: addAuditLines([], Array.isArray(request.audit) ? (request.audit as AuditEvent[]) : [], { ...writer, labels: await formLabels(String(request.workflowId)) }) })
        if (request.example) return json(res, 400, { error: 'Example requests can’t be saved' })
        // Only if there is none with this ID (two screens saving the same new request: one is told).
        const made = await update<Answer>(store, request.id, (latest) =>
          latest
            ? answer(409, { error: 'A request with this ID already exists' })
            : { write: request, entry: { at: Date.now(), requestId: request.id, branch: request.branch, ...by, action: 'created', status: { to: request.status } }, done: (saved) => ({ status: 201, body: { request: saved } }) },
        )
        return json(res, made.status, made.body)
      }
      return json(res, 405, { error: 'GET or POST only' })
    }

    // ── The ID check: recorded by the staff member who did it, never by a save ──
    if (route[2] === '/identity') {
      if (method !== 'POST') return json(res, 405, { error: 'POST only' })
      if (access.kiosk) return json(res, 403, { error: KIOSK_ONLY })
      const given = await body()
      const state = plain(given) ? ID_RESULTS.find((s) => s === given.state) : undefined
      if (!state) return json(res, 400, { error: `state must be one of: ${ID_RESULTS.join(', ')}` })
      const ref = state === 'verified' ? newIdRef() : undefined
      const done = await update<Answer>(store, id, (latest) => {
        if (!mine(latest)) return answer(404, { error: 'Not found' })
        if (latest.example) return answer(400, { error: 'Example requests can’t be changed' })
        const at = Date.now()
        const line: AuditEvent = { at, actor: actor.name, action: ID_CHECK_ACTION, detail: `${ID_WORDS[state]}${ref ? ` · reference ${ref}` : ''}` }
        return {
          // Whoever checked the ID is one of the request's makers from now on.
          write: withMaker({ ...latest, identity: { state, at, by: actor.name, ...(ref ? { ref } : {}) }, audit: [...(Array.isArray(latest.audit) ? (latest.audit as AuditEvent[]) : []), line] }, actor.id),
          entry: { at, requestId: id, branch: latest.branch, actor: who, action: 'id-checked', fields: ['identity'] },
          done: (saved) => ({ status: 200, body: { request: saved } }),
        }
      })
      return json(res, done.status, done.body)
    }

    // ── A person's right to their data: a copy of everything held, or all of it deleted ──
    if (route[2] === '/export' || route[2] === '/erase') {
      const erase = route[2] === '/erase'
      if (method !== (erase ? 'POST' : 'GET')) return json(res, 405, { error: erase ? 'POST only' : 'GET only' })
      if (access.kiosk) return json(res, 403, { error: KIOSK_ONLY })
      /** Why this person may not, if so: a manager only, at the request's own branch. */
      const refused = (r: SavedRequest) => (actor.access !== 'manager' ? MANAGER_ONLY : r.branch !== actor.branch ? OWN_BRANCH_ONLY : undefined)
      if (!erase) {
        const request = await own(id)
        if (!request) return json(res, 404, { error: 'Not found' })
        const no = refused(request)
        if (no) return json(res, 403, { error: no })
        // Recorded first: who took a copy, and when (nothing of what is in it).
        const at = Date.now()
        await store.note({ at, requestId: id, branch: request.branch, actor: who, action: 'exported' })
        const document = exportOf(request, await store.history(id), who, at, store.retentionDays)
        res.statusCode = 200
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.setHeader('Content-Disposition', `attachment; filename="assisa-request-${request.id.replace(/[^A-Za-z0-9-]/g, '')}.json"`)
        return void res.end(JSON.stringify(document, null, 2))
      }
      const done = await update<Answer>(store, id, (latest) => {
        if (!mine(latest)) return answer(404, { error: 'Not found' })
        const no = refused(latest)
        if (no) return answer(403, { error: no })
        if (latest.example) return answer(400, { error: 'Example requests can’t be deleted' })
        // A refund somebody is about to decide: decided first, so nothing is paid on a request that is gone.
        if (plain(latest.caseFile) && latest.caseFile.state === 'approval') return answer(409, { error: 'A refund on this request is waiting for a decision. Decide it first' })
        // Gone from storage, with everything of the customer's in it. What is left is this line:
        // who deleted it and when, and the status it had.
        return { remove: true, entry: { at: Date.now(), requestId: id, branch: latest.branch, actor: who, action: 'erased', status: { from: latest.status, to: 'erased' } }, done: () => ({ status: 200, body: { ok: true } }) }
      })
      return json(res, done.status, done.body)
    }

    if (route[2]) {
      if (method !== 'GET') return json(res, 405, { error: 'GET only' })
      if (access.kiosk) return json(res, 403, { error: KIOSK_ONLY })
      if (!(await own(id))) {
        // A discarded draft, or a request deleted for its customer, has no request any more, but its
        // history stays readable by its branch.
        const entries = await store.history(id)
        if (!entries.some((e) => e.action === 'discarded' || e.action === 'erased') || !entries.every((e) => sees(e.branch))) return json(res, 404, { error: 'Not found' })
        return json(res, 200, { entries })
      }
      return json(res, 200, { entries: await store.history(id) })
    }

    const request = await own(id)
    if (!request) return json(res, 404, { error: 'Not found' })
    if (method === 'GET') return json(res, 200, { request })
    if (method === 'PATCH') {
      const given = await body()
      const keys = (await formKeys(String(request.workflowId), false)) ?? new Set<string>()
      const checked = checkChange(plain(given) ? given.change : undefined, keys)
      if (!checked.ok) return json(res, 400, { error: checked.error })
      const change = checked.value
      const labelled: Writer = { ...writer, labels: await formLabels(String(request.workflowId)) }
      /** What the screen thought the server had, part by part (stamp.ts). */
      const was = plain(given) && plain(given.was) ? given.was : {}
      // Applied to the request as it is at the moment of saving (it may have changed since it was read
      // above: an approval, another screen), and saved only if nobody else saved in between.
      const done = await update<Answer>(store, id, (latest) => {
        if (!mine(latest)) return answer(404, { error: 'Not found' })
        if (latest.example) return answer(400, { error: 'Example requests can’t be changed' })
        // A part that changed on another screen since this one last had it: nothing is saved, and the
        // screen gets the request as it is now, to merge with and send again.
        const stale = Object.keys(change).filter((key) => !SERVER_ONLY.has(key) && !MERGED.has(key) && !CONVERSATION_PARTS.has(key) && typeof was[key] === 'string' && was[key] !== stampOf(latest[key]))
        if (stale.length) return answer(409, { error: CHANGED_ELSEWHERE, stale: true, fields: stale, request: latest })
        // Never the conversation: taken out before looking at what changed, so it is never a "change".
        const next = withoutConversation(applyChange(latest, change, labelled))
        const fields = changedFields(latest, next)
        const status = next.status !== latest.status ? { from: latest.status, to: next.status } : undefined
        // A status only moves forward: nothing goes back to a draft, or on from "submitted".
        if (status && !mayMove(status.from, status.to)) return answer(409, { error: `A request that is ${statusWords(status.from)} can’t be set to ${statusWords(status.to)}` })
        // The kiosk only ever marks its own complaint as logged, once Assisa has its ticket.
        if (status && access.kiosk && !(status.to === 'submitted' && plain(latest.caseFile) && typeof latest.caseFile.ticket === 'string')) return answer(403, { error: KIOSK_ONLY })
        if (!fields.length && !status && JSON.stringify(next) === JSON.stringify(latest)) return answer(200, { request: latest })
        return {
          // Changing the form's details is preparing it: whoever did can't approve its refund.
          write: preparing(fields) ? withMaker(next, actor.id) : next,
          entry: { at: Date.now(), requestId: id, branch: latest.branch, ...by, action: 'changed', ...(fields.length ? { fields } : {}), ...(status ? { status } : {}) },
          done: (saved) => ({ status: 200, body: { request: saved } }),
        }
      })
      return json(res, done.status, done.body)
    }
    if (method === 'DELETE') {
      const done = await update<Answer>(store, id, (latest) => {
        if (!mine(latest)) return answer(404, { error: 'Not found' })
        if (latest.status !== 'draft') return answer(409, { error: 'Only a draft can be discarded' })
        // Looked into at the bank already (a ticket, perhaps a refund): it stays, even while a draft.
        if (latest.caseFile) return answer(409, { error: 'A complaint Assisa has looked into can’t be discarded' })
        if (latest.example) return answer(400, { error: 'Example requests can’t be discarded' })
        return { remove: true, entry: { at: Date.now(), requestId: id, branch: latest.branch, ...by, action: 'discarded', status: { from: 'draft', to: 'discarded' } }, done: () => ({ status: 200, body: { ok: true } }) }
      })
      return json(res, done.status, done.body)
    }
    return json(res, 405, { error: 'GET, PATCH or DELETE only' })
  } catch (e) {
    if (e instanceof BadInput) return json(res, e.status, { error: e.message })
    // The storage couldn't be reached (or the request kept changing under this save): say so, so the
    // console keeps the request on screen and retries.
    console.error(`[requests] storage unavailable: ${e instanceof Error ? e.message : String(e)}`)
    return json(res, 503, { error: 'Saved requests are unavailable right now' })
  }
}

class BadInput extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
