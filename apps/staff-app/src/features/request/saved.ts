// The console's side of saved requests (server/requests.ts): load, save the parts that changed,
// discard a draft, read a request's history. Nothing about a request is kept in the browser's own
// storage: while the server can't be reached, what staff entered stays on screen and is saved when
// it can be.
//
// Two screens can have the same request open (the kiosk and the desk; two consoles). A save says what
// this screen thought the server had for each part it changes; if another screen changed that part
// meanwhile, the server saves nothing and answers with the request as it is now. The save is then
// merged with it here and sent again, so neither screen's work is lost (`rebase`).
import { fieldDef } from '../../data/workflow'
import { STATUS } from '../../lib/format'
import type { AssistedRequest, IdentityState, Staff, Status } from '../../types'
import { guestHeaders } from '../guest/guest'
import { mergeAudit } from './mergeAudit'
import { sameValue, stampOf } from './stamp'

/** Where the server keeps them: `shared` survives restarts; `memory` is lost when it restarts. */
export type Storage = 'shared' | 'memory'

/** One line of a request's history, as the server records it (field names, never values). */
export type HistoryEntry = {
  at: number
  requestId: string
  actor: { id: string; name: string }
  action: 'created' | 'changed' | 'discarded' | 'id-checked' | 'exported' | 'erased'
  fields?: string[]
  status?: { from?: string; to: string }
}

export class SaveError extends Error {
  readonly status: number
  /** Changed on another screen meanwhile (409): the request as the server has it now. */
  readonly current?: Record<string, unknown>
  constructor(status: number, message: string, current?: Record<string, unknown>) {
    super(message)
    this.status = status
    this.current = current
  }
  /** The server or the connection is down: worth trying again by itself. A 4xx is not. */
  get retry() {
    return this.status === 0 || this.status >= 500
  }
}

/** A save with no answer for this long has failed (and is tried again): without it, a connection
 *  that hangs would leave "saving" on screen for ever. */
const SAVE_TIMEOUT_MS = 20_000

const headers = (staff: Staff) => ({ ...guestHeaders(), 'X-Assisa-Staff-Id': staff.id, 'Content-Type': 'application/json' })

async function call<T>(staff: Staff, path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api/requests${path}`, { ...init, headers: headers(staff), cache: 'no-store', signal: AbortSignal.timeout(SAVE_TIMEOUT_MS) })
  } catch {
    throw new SaveError(0, 'No connection')
  }
  const body = (await res.json().catch(() => ({}))) as T & { error?: string; stale?: boolean; request?: Record<string, unknown> }
  if (!res.ok) throw new SaveError(res.status, body.error ?? `Status ${res.status}`, body.stale ? body.request : undefined)
  return body
}

/** What is saved of a request: everything but the message Assisa is still reading, and everything of
 *  the conversation. The server keeps no conversation (server/conversation.ts), so none is sent: the
 *  chat, the customer's words (`narrative`), the words an answer was taken from (`heard`), what a
 *  staff check says the customer said (`said`) and the detail of an audit line stay in this browser, for the live session only. */
export function savedForm(r: AssistedRequest): Record<string, unknown> {
  const { pending: _pending, ...rest } = r
  const form = JSON.parse(JSON.stringify(rest)) as Record<string, unknown>
  form.chat = []
  form.narrative = ''
  for (const v of Object.values((form.values ?? {}) as Record<string, Record<string, unknown>>)) delete v.heard
  form.audit = ((form.audit ?? []) as Record<string, unknown>[]).map(({ detail: _detail, ...line }) => line)
  // A staff check keeps what was checked and when, never what the customer said.
  if (Array.isArray(form.staffChecks)) form.staffChecks = (form.staffChecks as Record<string, unknown>[]).map(({ said: _said, ...check }) => check)
  return form
}

/** `now` (as the server has it), with the conversation `here` has in memory: the server holds none, so
 *  a request taken from it must not wipe what is on screen. An answer keeps its `heard` only while it
 *  is still the same answer. */
function withConversation(now: AssistedRequest, here: AssistedRequest): AssistedRequest {
  const values = Object.fromEntries(
    Object.entries(now.values ?? {}).map(([key, v]) => {
      const was = here.values?.[key]
      return [key, was?.heard !== undefined && was.value === v.value ? { ...v, heard: was.heard } : v]
    }),
  )
  // A staff check keeps what the customer said only here, while the same check is on screen.
  const staffChecks = now.staffChecks?.map((c) => {
    const said = here.staffChecks?.find((h) => h.key === c.key && h.at === c.at)?.said
    return said !== undefined && c.said === undefined ? { ...c, said } : c
  })
  return { ...now, chat: here.chat, narrative: here.narrative, values, ...(staffChecks ? { staffChecks } : {}) }
}

/** The requests the server has in the very version the customer confirmed (`onServer`: each as the
 *  server last took it). The kiosk says "the staff have your form" only for one of these. */
export function confirmedOn(onServer: ReadonlyMap<string, Record<string, unknown>>): Set<string> {
  const confirmed = new Set<string>()
  for (const [id, saved] of onServer) {
    if (typeof saved.confirmedVersion === 'number' && saved.confirmedVersion === saved.version) confirmed.add(id)
  }
  return confirmed
}

/** The saved requests read again, merged with those on screen (`here`; `onServer`: each as the
 *  server last had it). One with changes not saved yet keeps them, but always takes the server's case
 *  file (only the server writes it) and any audit lines the server added (a decision made elsewhere);
 *  the rest are brought up to date, new ones are added, and, when the list is `complete`, those gone
 *  from the server (a draft discarded at the kiosk) are removed. `complete` may also say it request
 *  by request (`goneFrom`): the list comes a page at a time, and only a request the page would have
 *  held is known to be gone. `saved`: each one as the server now
 *  has it, to save against. `discarding`: drafts discarded on this screen, not yet on the server:
 *  never brought back. `showing`: cases this screen is still showing step by step: left as they are. */
export function mergeSaved(here: AssistedRequest[], fromServer: AssistedRequest[], onServer: ReadonlyMap<string, Record<string, unknown>>, complete: boolean | ((r: AssistedRequest) => boolean), discarding: ReadonlySet<string> = new Set(), showing: ReadonlySet<string> = new Set()) {
  const fresh = new Map(fromServer.map((r) => [r.id, r]))
  const saved = new Map(onServer)
  const known = new Set(here.map((r) => r.id))
  const gone = (r: AssistedRequest) => (typeof complete === 'function' ? complete(r) : complete)
  const unchanged = (r: AssistedRequest) => !r.example && onServer.has(r.id) && JSON.stringify(savedForm(r)) === JSON.stringify(onServer.get(r.id))
  const requests = here.flatMap((r) => {
    if (showing.has(r.id)) return [r]
    if (!unchanged(r)) {
      const now = fresh.get(r.id)
      if (!now) return [r]
      const audit = mergeAudit(r.audit, now.audit)
      const caseFile = now.caseFile ?? r.caseFile
      if (audit === r.audit && JSON.stringify(caseFile) === JSON.stringify(r.caseFile)) return [r]
      // What the server has of these two moves too, so neither is sent back to it.
      const was = onServer.get(r.id)
      if (was) saved.set(r.id, { ...was, audit: savedForm(now).audit, ...(now.caseFile ? { caseFile: savedForm(now).caseFile } : {}) })
      return [{ ...r, audit, ...(caseFile ? { caseFile } : {}) }]
    }
    const now = fresh.get(r.id)
    if (now) saved.set(r.id, savedForm(now))
    else if (gone(r)) saved.delete(r.id)
    return now ? [withConversation(now, r)] : gone(r) ? [] : [r]
  })
  for (const r of fromServer) {
    if (known.has(r.id) || discarding.has(r.id)) continue
    requests.push(r)
    saved.set(r.id, savedForm(r))
  }
  return { requests, saved }
}

/** The top-level parts that differ (a part that is gone is sent as null, to clear it). */
export function changeBetween(before: Record<string, unknown>, after: Record<string, unknown>): Record<string, unknown> {
  const change: Record<string, unknown> = {}
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) change[key] = key in after ? after[key] : null
  }
  return change
}

/** What each change was worked out from: what this screen thought the server had (`changeRequest`
 *  says so to the server, and merges from it if another screen saved meanwhile). */
const madeFrom = new WeakMap<object, Record<string, unknown>>()

/** Only the server writes these (server/requests.ts): never sent as a change. */
const SERVER_ONLY = ['caseFile', 'rev', 'kiosk', 'makers']
/** Merged by the server whatever it had: nothing to compare. */
const SERVER_MERGED = new Set(['audit', 'identity'])

/** What a save sends as a change: the parts that differ, never the case file (only the server
 *  writes it, server/cases.ts; a new request may still carry the one it started with). */
export function changeToSave(before: Record<string, unknown>, after: Record<string, unknown>): Record<string, unknown> {
  const change = changeBetween(before, after)
  for (const key of SERVER_ONLY) delete change[key]
  madeFrom.set(change, before)
  return change
}

type Line = Record<string, unknown>
const listOf = (v: unknown): Line[] => (Array.isArray(v) ? (v as Line[]) : [])
const atOf = (v: unknown) => (v && typeof v === 'object' && typeof (v as Line).at === 'number' ? ((v as Line).at as number) : 0)

/** A list both screens added to (the conversation, the staff checks): theirs, with what this screen
 *  added since `base`, in time order. Nothing either screen added is dropped. */
function bothLists(base: unknown, mine: unknown, theirs: unknown): Line[] {
  const text = (l: Line) => stampOf(l)
  const had = new Set([...listOf(base), ...listOf(theirs)].map(text))
  const added = listOf(mine).filter((l) => !had.has(text(l)))
  if (!added.length) return listOf(theirs)
  return [...listOf(theirs), ...added].map((l, i) => ({ l, i })).sort((a, b) => atOf(a.l) - atOf(b.l) || a.i - b.i).map((x) => x.l)
}

/** The form's details, answer by answer: one only one screen changed is kept; one both changed goes
 *  to whichever was entered later. */
function bothValues(base: unknown, mine: unknown, theirs: unknown): Line {
  const [b, m, t] = [base, mine, theirs].map((v) => (v && typeof v === 'object' ? (v as Line) : {}))
  const out: Line = {}
  for (const key of new Set([...Object.keys(t), ...Object.keys(m)])) {
    const pick = sameValue(m[key], b[key]) ? t[key] : sameValue(t[key], b[key]) ? m[key] : atOf(m[key]) >= atOf(t[key]) ? m[key] : t[key]
    if (pick !== undefined) out[key] = pick
  }
  return out
}

/** A change made from `before`, when the server has `theirs` instead: the same change, with the parts
 *  another screen also changed merged rather than overwritten. Lists keep both screens' lines, the
 *  form keeps both screens' answers, a count keeps the higher; for anything else that both changed,
 *  this screen's (the one a person is at now) stands. */
export function rebase(before: Record<string, unknown>, change: Record<string, unknown>, theirs: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, mine] of Object.entries(change)) {
    const untouched = sameValue(theirs[key], before[key])
    if (untouched || SERVER_MERGED.has(key) || mine === null) out[key] = mine
    else if (key === 'chat' || key === 'staffChecks') out[key] = bothLists(before[key], mine, theirs[key])
    else if (key === 'values') out[key] = bothValues(before[key], mine, theirs[key])
    else if (key === 'version' || key === 'quarantined') out[key] = Math.max(Number(mine) || 0, Number(theirs[key]) || 0)
    else out[key] = mine
  }
  return out
}

/** For each part of a change, the mark of what this screen thought the server had (stamp.ts). */
const wasOf = (base: Record<string, unknown>, change: Record<string, unknown>) =>
  Object.fromEntries(Object.keys(change).filter((key) => !SERVER_MERGED.has(key)).map((key) => [key, stampOf(base[key])]))

/** A save is merged with another screen's and sent again at most this many times in a row. */
const MERGE_TRIES = 3

/** A page of the list: `next` is where the page after starts; none when this was the last. */
export type Listed = { requests: AssistedRequest[]; storage: Storage; next?: string }

/** The newest requests this person may see (their branch's; a manager's: every branch's), or the
 *  page that starts at `from`. */
export const loadRequests = (staff: Staff, page: { limit?: number; from?: string } = {}) => {
  const query = new URLSearchParams({ ...(page.limit ? { limit: String(page.limit) } : {}), ...(page.from ? { from: page.from } : {}) }).toString()
  return call<Listed>(staff, query ? `?${query}` : '')
}

/** The newest page, read again: which requests on screen, missing from it, are gone from the
 *  server. All of them when the page was the whole list; otherwise only those started after the
 *  oldest one on the page (an older one is simply further down the list, not gone). */
export function goneFrom(page: { requests: readonly { createdAt: number }[]; next?: string }): boolean | ((r: { createdAt: number }) => boolean) {
  if (!page.next) return true
  const oldest = Math.min(...page.requests.map((r) => r.createdAt))
  return (r) => r.createdAt > oldest
}
export const createRequest = (staff: Staff, request: Record<string, unknown>) => call(staff, '', { method: 'POST', body: JSON.stringify({ request }) })

/** Save a change (from `changeToSave`). If another screen changed the same parts meanwhile, it is
 *  merged with what the server has now and sent again. */
export async function changeRequest(staff: Staff, id: string, change: Record<string, unknown>) {
  const before = madeFrom.get(change)
  let send = change
  let base = before
  for (let tries = 0; ; tries++) {
    try {
      return await call(staff, `/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ change: send, ...(base ? { was: wasOf(base, send) } : {}) }) })
    } catch (e) {
      if (!(e instanceof SaveError && e.status === 409 && e.current && before) || tries >= MERGE_TRIES) throw e
      send = rebase(before, change, e.current)
      base = e.current
    }
  }
}
/** Record the bank's ID check as the signed-in staff member (`POST /api/requests/:id/identity`). The
 *  server writes the result, its reference, who and when, and answers with them. A request the
 *  server doesn't have yet is saved first (`saveFirst`), then the check is tried again. */
export async function recordIdCheck(staff: Staff, id: string, state: IdentityState, saveFirst: () => void = () => {}, waitMs = 1200): Promise<AssistedRequest['identity']> {
  for (let tries = 0; ; tries++) {
    try {
      return (await call<{ request: AssistedRequest }>(staff, `/${encodeURIComponent(id)}/identity`, { method: 'POST', body: JSON.stringify({ state }) })).request.identity
    } catch (e) {
      if (!(e instanceof SaveError && e.status === 404) || tries >= 2) throw e
      saveFirst()
      await new Promise((done) => setTimeout(done, waitMs))
    }
  }
}
export const discardRequest = (staff: Staff, id: string) => call(staff, `/${encodeURIComponent(id)}`, { method: 'DELETE' })

/** A manager at the request's own branch (the server checks; the screen only decides what to show). */
export const mayHandleData = (staff: Pick<Staff, 'branch' | 'access'> | null, request: Pick<AssistedRequest, 'branch' | 'example'>) =>
  !!staff && staff.access === 'manager' && staff.branch === request.branch && !request.example

/** A copy of everything held on a request (`GET /api/requests/:id/export`): the document, and the
 *  name to save it under. For a customer who asks for their data. */
export async function exportRequest(staff: Staff, id: string): Promise<{ name: string; blob: Blob }> {
  let res: Response
  try {
    res = await fetch(`/api/requests/${encodeURIComponent(id)}/export`, { headers: headers(staff), cache: 'no-store', signal: AbortSignal.timeout(SAVE_TIMEOUT_MS) })
  } catch {
    throw new SaveError(0, 'No connection')
  }
  if (!res.ok) throw new SaveError(res.status, ((await res.json().catch(() => ({}))) as { error?: string }).error ?? `Status ${res.status}`)
  return { name: `assisa-request-${id}.json`, blob: await res.blob() }
}

/** Delete a request, with every detail of its customer (`POST /api/requests/:id/erase`). */
export const eraseRequest = (staff: Staff, id: string) => call(staff, `/${encodeURIComponent(id)}/erase`, { method: 'POST' })
export const loadHistory = async (staff: Staff, id: string) => (await call<{ entries: HistoryEntry[] }>(staff, `/${encodeURIComponent(id)}/audit`)).entries

/** A new draft ID: random, so two tabs or a reload never reuse one. No 0/O or 1/I. */
export function newRequestId() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  return `AR-${Array.from(bytes, (b) => letters[b % letters.length]).join('')}`
}

// ── History, in words ──

const PARTS: Record<string, string> = {
  chat: 'Conversation',
  phase: 'Conversation',
  asking: 'Conversation',
  unclearHeard: 'Conversation',
  narrative: 'Customer’s own words',
  notice: 'Notice choice',
  identity: 'Identity check',
  staffChecks: 'Staff checks',
  otherService: 'Other service asked for',
  quarantined: 'Sensitive values hidden',
  confirmedVersion: 'Customer confirmation',
  handoff: 'How it reaches the bank',
  reference: 'Bank reference',
  referenceSource: 'Bank reference',
  reason: 'Reason given by the bank',
  assignedTo: 'Staff attending (kiosk)',
  caseFile: 'Assisa’s case',
}

/** "Amount", "Conversation"…: what changed, in the console's words, each once. */
export function changedLabels(fields: string[] = []): string[] {
  const labels = fields.map((f) => {
    if (f.startsWith('values.')) return fieldDef(f.slice(7))?.label ?? f.slice(7)
    return PARTS[f] ?? f
  })
  return [...new Set(labels)]
}

const statusLabel = (s: string) => (s in STATUS ? STATUS[s as Status].label : s === 'discarded' ? 'Discarded' : s)

/** The line's heading: "Started", "Sent: Draft → Pending", "Changed", "Discarded". */
export function historyTitle(e: HistoryEntry): string {
  if (e.action === 'created') return e.status && e.status.to !== 'draft' ? `Saved as ${statusLabel(e.status.to)}` : 'Started'
  if (e.action === 'discarded') return 'Discarded the draft'
  if (e.action === 'id-checked') return 'Recorded the ID check'
  if (e.action === 'exported') return 'Downloaded a copy'
  if (e.action === 'erased') return 'Deleted the customer’s details'
  if (e.status?.from) return `${statusLabel(e.status.from)} → ${statusLabel(e.status.to)}`
  return 'Changed'
}
