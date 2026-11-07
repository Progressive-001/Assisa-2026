// The console's side of saved requests (server/requests.ts): load, save the parts that changed,
// discard a draft, read a request's history. Nothing about a request is kept in the browser's own
// storage: while the server can't be reached, what staff entered stays on screen and is saved when
// it can be.
import { fieldDef } from '../../data/workflow'
import { STATUS } from '../../lib/format'
import type { AssistedRequest, Staff, Status } from '../../types'
import { guestHeaders } from '../guest/guest'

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

const headers = (staff: Staff) => ({ ...guestHeaders(), 'X-Assisa-Staff-Id': staff.id, 'Content-Type': 'application/json' })

async function call<T>(staff: Staff, path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api/requests${path}`, { ...init, headers: headers(staff), cache: 'no-store' })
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

/** The top-level parts that differ (a part that is gone is sent as null, to clear it). */
export function changeBetween(before: Record<string, unknown>, after: Record<string, unknown>): Record<string, unknown> {
  const change: Record<string, unknown> = {}
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) change[key] = key in after ? after[key] : null
  }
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
