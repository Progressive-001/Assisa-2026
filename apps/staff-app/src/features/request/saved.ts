// The console's side of saved requests (server/requests.ts): load, save the parts that changed,
// discard a draft, read a request's history. Nothing about a request is kept in the browser's own
// storage: while the server can't be reached, what staff entered stays on screen and is saved when
// it can be.
import { fieldDef } from '../../data/workflow'
import { STATUS } from '../../lib/format'
import type { AssistedRequest, Staff, Status } from '../../types'
import { guestHeaders } from '../guest/guest'
import { mergeAudit } from './mergeAudit'

/** Where the server keeps them: `shared` survives restarts; `memory` is lost when it restarts. */
export type Storage = 'shared' | 'memory'

/** One line of a request's history, as the server records it (field names, never values). */
export type HistoryEntry = {
  at: number
  requestId: string
  actor: { id: string; name: string }
  action: 'created' | 'changed' | 'discarded'
  fields?: string[]
  status?: { from?: string; to: string }
}

export class SaveError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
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
  const body = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new SaveError(res.status, body.error ?? `Status ${res.status}`)
  return body
}

/** What is saved of a request: everything but the message Assisa is still reading. */
export function savedForm(r: AssistedRequest): Record<string, unknown> {
  const { pending: _pending, ...rest } = r
  return JSON.parse(JSON.stringify(rest)) as Record<string, unknown>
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
 *  from the server (a draft discarded at the kiosk) are removed. `saved`: each one as the server now
 *  has it, to save against. `discarding`: drafts discarded on this screen, not yet on the server:
 *  never brought back. `showing`: cases this screen is still showing step by step: left as they are. */
export function mergeSaved(here: AssistedRequest[], fromServer: AssistedRequest[], onServer: ReadonlyMap<string, Record<string, unknown>>, complete: boolean, discarding: ReadonlySet<string> = new Set(), showing: ReadonlySet<string> = new Set()) {
  const fresh = new Map(fromServer.map((r) => [r.id, r]))
  const saved = new Map(onServer)
  const known = new Set(here.map((r) => r.id))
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
    else if (complete) saved.delete(r.id)
    return now ? [now] : complete ? [] : [r]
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

/** What a save sends as a change: the parts that differ, never the case file (only the server
 *  writes it, server/cases.ts; a new request may still carry the one it started with). */
export function changeToSave(before: Record<string, unknown>, after: Record<string, unknown>): Record<string, unknown> {
  const { caseFile: _caseFile, ...change } = changeBetween(before, after)
  return change
}

export const loadRequests = (staff: Staff) => call<{ requests: AssistedRequest[]; storage: Storage }>(staff, '')
export const createRequest = (staff: Staff, request: Record<string, unknown>) => call(staff, '', { method: 'POST', body: JSON.stringify({ request }) })
export const changeRequest = (staff: Staff, id: string, change: Record<string, unknown>) => call(staff, `/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ change }) })
export const discardRequest = (staff: Staff, id: string) => call(staff, `/${encodeURIComponent(id)}`, { method: 'DELETE' })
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
  if (e.status?.from) return `${statusLabel(e.status.from)} → ${statusLabel(e.status.to)}`
  return 'Changed'
}
