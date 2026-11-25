// The staff console's saved requests: a small REST API (PRD v1.2 §19: the browser talks to a
// documented service, never to the database).
//
//   GET    /api/requests            → { requests, storage }  your branch's requests, newest first
//   POST   /api/requests            { request } → 201 { request }   a new request
//   GET    /api/requests/:id        → { request }
//   PATCH  /api/requests/:id        { change, was? } → { request }   only the parts that changed (never
//                                    the case file: cases.ts is its only writer; audit lines are merged).
//                                    `was`: for each part, the mark (stamp.ts) of what the screen thought
//                                    the server had; if that part changed on another screen meanwhile,
//                                    409 { stale: true, fields, request } and nothing is saved: the
//                                    screen merges with `request` and sends again (saved.ts)
//   DELETE /api/requests/:id        → { ok }   a draft only; its history stays
//   GET    /api/requests/:id/audit  → { entries }  who did what, when (field names, never values)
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
// No lost updates: every write goes through requestWrites.ts (saved only if nobody else saved in
// between, else redone on top of theirs), and each saved request carries its revision (`rev`).

import type { IncomingMessage, ServerResponse } from 'node:http'
import { STAFF, WORKFLOW } from '../src/data/workflow.ts'
import { canSeeBranch, type StaffRole } from '../src/features/staff/access.ts'
import { mergeAudit } from '../src/features/request/mergeAudit.ts'
import type { AuditEvent } from '../src/types.ts'
import { stampOf } from '../src/features/request/stamp.ts'
import { json, readBody } from './http.ts'
import type { RequestStore, SavedRequest } from './requestStore.ts'
import { update, type Step } from './requestWrites.ts'

export const MAX_BODY = 512 * 1024 // a long conversation is well under this
const MAX_LIST = 500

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
    { state: oneOf('not-checked', 'verified', 'not-verified', 'unavailable', 'needs-review'), ref: text(120), at: number, bankName: text(200), disputedName: text(200), disputes: number },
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
  audit: list(3000, shape({ at: number, actor: text(80), action: text(200), detail: text(1000) }, ['at', 'actor', 'action'])),
  /** A synthetic example request (local use without storage). */
  example: flag,
  /** After the customer confirmed a complaint: what Assisa checked and did about it. */
  caseFile,
  /** Its revision: set by the server with every save (requestStore.ts), whatever a screen sends. */
  rev: number,
  /** Started by a kiosk's limited session: which one, and when. Set by the server, never by a screen. */
  kiosk: shape({ session: text(60), at: number }, ['session', 'at']),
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
const SERVER_ONLY = new Set(['caseFile', 'rev', 'kiosk'])
/** Merged by the server, never replaced: not checked against what the screen thought it had. */
const MERGED = new Set(['audit'])

/** What a stale save is told (shown to staff only if merging by itself didn't work). */
export const CHANGED_ELSEWHERE = 'This request was changed on another screen. Please try again'

/** Apply a checked change. The case file is never changed by a save (only cases.ts writes it), and
 *  the audit trail is merged, not replaced: a line the server added (a decision made elsewhere) stays
 *  even when the screen saving hadn't seen it yet. */
export function applyChange(request: SavedRequest, change: Record<string, unknown>): SavedRequest {
  const next: SavedRequest = { ...request }
  for (const [key, value] of Object.entries(change)) {
    if (SERVER_ONLY.has(key)) continue
    if (key === 'audit') next.audit = mergeAudit(value as AuditEvent[], Array.isArray(request.audit) ? (request.audit as AuditEvent[]) : [])
    else if (value === null && CLEARABLE.has(key)) delete next[key]
    else next[key] = value
  }
  return next
}

/** Bookkeeping that changes with everything else; not worth a line in the history. */
const QUIET = new Set(['version', 'audit', 'status', 'rev', 'kiosk'])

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

const ROUTE = /^\/api\/requests(?:\/([^/]+))?(\/audit)?\/?$/

/** Handles /api/requests…; false when the address isn't one of its own. */
export function isRequestsPath(url: string) {
  return ROUTE.test(url)
}

/** A form's details, by its ID: the complaint form's, or a published form's (`forNew`: only a form
 *  new requests may use; otherwise a retired one too, for requests already on it). */
export type FormKeys = (id: string, forNew: boolean) => Promise<Set<string> | undefined>
const complaintOnly: FormKeys = async (id) => (id === WORKFLOW.id ? FIELD_KEYS : undefined)

export async function handleRequests(store: RequestStore, access: Access, req: IncomingMessage, res: ServerResponse, url: string, formKeys: FormKeys = complaintOnly): Promise<void> {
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
        const all = await store.list(MAX_LIST)
        return json(res, 200, { requests: all.filter((r) => sees(r.branch)), storage: store.kind })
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
        const { caseFile: _never, rev: _rev, kiosk: _kiosk, ...request } = checked.value as SavedRequest & { caseFile?: unknown }
        if (!sees(request.branch) || (access.kiosk && request.branch !== actor.branch)) return json(res, 403, { error: 'Requests can only be started for your own branch' })
        // Started at the kiosk: the server says so (which kiosk session, and when), whatever was sent.
        if (access.kiosk) Object.assign(request, { channel: 'kiosk', kiosk: { session: access.kiosk, at: Date.now() } })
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

    if (route[2]) {
      if (method !== 'GET') return json(res, 405, { error: 'GET only' })
      if (access.kiosk) return json(res, 403, { error: KIOSK_ONLY })
      if (!(await own(id))) {
        // A discarded draft has no request any more, but its history stays readable by its branch.
        const entries = await store.history(id)
        if (!entries.some((e) => e.action === 'discarded') || !entries.every((e) => sees(e.branch))) return json(res, 404, { error: 'Not found' })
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
      /** What the screen thought the server had, part by part (stamp.ts). */
      const was = plain(given) && plain(given.was) ? given.was : {}
      // Applied to the request as it is at the moment of saving (it may have changed since it was read
      // above: an approval, another screen), and saved only if nobody else saved in between.
      const done = await update<Answer>(store, id, (latest) => {
        if (!mine(latest)) return answer(404, { error: 'Not found' })
        if (latest.example) return answer(400, { error: 'Example requests can’t be changed' })
        // A part that changed on another screen since this one last had it: nothing is saved, and the
        // screen gets the request as it is now, to merge with and send again.
        const stale = Object.keys(change).filter((key) => !SERVER_ONLY.has(key) && !MERGED.has(key) && typeof was[key] === 'string' && was[key] !== stampOf(latest[key]))
        if (stale.length) return answer(409, { error: CHANGED_ELSEWHERE, stale: true, fields: stale, request: latest })
        const next = applyChange(latest, change)
        const fields = changedFields(latest, next)
        const status = next.status !== latest.status ? { from: latest.status, to: next.status } : undefined
        if (!fields.length && !status && JSON.stringify(next) === JSON.stringify(latest)) return answer(200, { request: latest })
        return {
          write: next,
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
