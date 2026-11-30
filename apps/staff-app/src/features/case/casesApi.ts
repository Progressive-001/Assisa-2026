// Assisa's casework, done on the server (server/cases.ts). A real bank's systems are only ever called
// from a server, never from a browser, so looking into a complaint and approving or declining what she
// prepared all happen there. The screens only show it: the step-by-step card, the decision buttons, a
// waiting kiosk. One case can be decided from anywhere (this console, another console's dashboard, a
// one-tap link on a supervisor's phone, later the bank's own complaints system) and every screen showing
// it catches up.
//
// The server is the only writer of `caseFile` (a save from a screen never changes it). A decision adds
// its own line to the audit trail on the server; screens merge audit lines, never replace them. Assisa's
// words to the customer are added by the screen the customer is in front of (the one that ran the
// conversation), when it sees the decision.

import type { AssistedRequest, AuditEvent, CaseFile, Staff } from '../../types'
import type { DemoAnswer } from '../resolve/investigate'
import { guestHeaders } from '../guest/guest'
import { savedForm } from '../request/saved'

/** Where a decision came from, kept in the audit trail. */
export type DecisionChannel = 'console' | 'link' | 'bank-system'

/** Why the server refused a decision, in words a staff member can act on. */
export type DecisionRefusal =
  /** Not waiting for a decision any more (someone else decided first). */
  | 'already-decided'
  /** At the kiosk: the desk must check the customer's ID first. */
  | 'id-not-checked'
  /** Above what a staff member may approve: a manager must (approvalLimit.ts). */
  | 'over-limit'
  /** Maker-checker: the person who helped the customer can't approve their own case. */
  | 'same-person'
  /** The link expired, was used already, or no longer matches the case (the amount changed). */
  | 'link-not-valid'
  /** The bank's system didn't answer: safe to try again, it never pays twice. */
  | 'bank-down'
  /** No real bank system is connected here: nothing can be paid from Assisa. */
  | 'no-bank'

export type DecisionResult =
  | { ok: true; caseFile: CaseFile; audit: AuditEvent }
  | { ok: false; refusal: DecisionRefusal; caseFile?: CaseFile }

/** What a one-tap approval link shows before anyone signs in: nothing personal beyond what the
 *  approver needs (masked numbers, first name). */
export type LinkSummary = {
  requestId: string
  ticket?: string
  customer: string
  branch: string
  caseFile: CaseFile
  /** Seconds left before the link stops working. */
  expiresIn: number
}

/** The server couldn't be reached, or refused the call (`status`: 0 for no connection). */
export class CaseError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** A staff member's calls say who is signed in at this console (the demo sign-in); a guest's say nothing. */
const headers = (staff: Staff | null) => ({ ...guestHeaders(), ...(staff ? { 'X-Assisa-Staff-Id': staff.id } : {}), 'Content-Type': 'application/json' })

async function call<T>(staff: Staff | null, path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api/cases${path}`, { ...init, headers: headers(staff), cache: 'no-store' })
  } catch {
    throw new CaseError(0, 'No connection')
  }
  const body = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new CaseError(res.status, body.error ?? `Status ${res.status}`)
  return body
}

const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })
const at = (id: string) => `/${encodeURIComponent(id)}`

/** `POST /api/cases/investigate`
 *  Body: `{ request, demo? }`. Staff and kiosk: the request must already be saved (flush first); the
 *  server looks into its own saved copy (only `request.id` is used) and saves the finished case file.
 *  Guest demo: the whole request is sent, nothing is stored, only the pretend bank is ever used.
 *  Answer: `{ steps: CaseFile[] }`, each step as it happened; the screen shows them one by one. */
export async function investigateOnServer(staff: Staff | null, request: AssistedRequest, demo?: DemoAnswer): Promise<CaseFile[]> {
  const body = staff ? { request: { id: request.id }, demo } : { request: savedForm(request), demo }
  return (await call<{ steps: CaseFile[] }>(staff, '/investigate', post(body))).steps
}

/** `GET /api/cases/:id`: the case as the server has it now, to catch up with a decision made
 *  elsewhere. Answer: `{ caseFile, audit }` (audit: the request's audit trail). */
export async function caseNow(staff: Staff, id: string): Promise<{ caseFile?: CaseFile; audit: AuditEvent[] } | null> {
  try {
    return await call<{ caseFile?: CaseFile; audit: AuditEvent[] }>(staff, at(id))
  } catch (e) {
    if (e instanceof CaseError && e.status === 404) return null
    throw e
  }
}

/** `POST /api/cases/:id/approve` and `POST /api/cases/:id/decline`
 *  Body: `{ channel: 'console', demo?, request? }` (`request` only for the guest demo, which isn't
 *  stored). The approver is whoever is signed in; never taken from the body. */
export function decideCase(staff: Staff | null, request: AssistedRequest, decision: 'approve' | 'decline', demo?: DemoAnswer): Promise<DecisionResult> {
  return call<DecisionResult>(staff, `${at(request.id)}/${decision}`, post({ channel: 'console', demo, ...(staff ? {} : { request: savedForm(request) }) }))
}

/** `POST /api/cases/:id/link`: a one-tap approval link for this case (staff only).
 *  Answer: `{ url, expiresAt }`; the url is `/approve/<token>` on this site. */
export function approvalLink(staff: Staff, id: string): Promise<{ url: string; expiresAt: number }> {
  return call(staff, `${at(id)}/link`, post({}))
}

/** `GET /api/cases/link/:token`: what the link is for (staff only: the page asks to sign in first). */
export function linkSummary(staff: Staff, token: string): Promise<LinkSummary | { refusal: DecisionRefusal }> {
  return call(staff, `/link/${encodeURIComponent(token)}`)
}

/** `POST /api/cases/link/:token` Body: `{ decision: 'approve' | 'decline' }`. The link works once. */
export function decideByLink(staff: Staff, token: string, decision: 'approve' | 'decline'): Promise<DecisionResult> {
  return call(staff, `/link/${encodeURIComponent(token)}`, post({ decision }))
}
