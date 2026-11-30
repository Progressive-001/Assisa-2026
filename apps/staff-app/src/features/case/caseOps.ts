// Pure updates to a request as Assisa looks into it (features/resolve): the case card in the
// conversation, the case file, the audit trail, and what she says. The store applies them inside
// `speaking(request.language, …)`, so every line is in the conversation's own language.

import type { AssistedRequest, AuditEvent, CaseFile } from '../../types'
import { callName } from '../assistant/agent'
import { lines as L } from '../language/lines'
import { mergeAudit } from '../request/mergeAudit'
import { addAudit, addMessages } from '../request/requestOps'
import { needsDesk, unverifiedAtKiosk, urgentForStaff } from './caseRules'
import { maskNumbers, naira, outcomeLine } from './caseWords'

/** Who does it, in the audit trail. */
export const CASE_ACTOR = 'Assisa'

/** ", Kehinde", or nothing when the name isn't known. */
const toOf = (r: AssistedRequest) => {
  const name = callName(r.values)
  return name ? `, ${name}` : ''
}

/** She starts: the line with the case card under it, and an empty case file at once (so it can't be
 *  started twice, here or on another screen). */
export function startCase(r: AssistedRequest, now = Date.now()): AssistedRequest {
  if (r.caseFile) return r
  const said = addMessages(r, 'assistant', [r.channel === 'kiosk' ? L.caseStartKiosk : L.caseStart])
  const card = { ...said.chat[said.chat.length - 1], caseCard: true }
  const next = { ...said, chat: [...said.chat.slice(0, -1), card], caseFile: { state: 'checking' as const, checks: [], startedAt: now } }
  return addAudit(next, CASE_ACTOR, 'Started looking into the complaint', 'In the bank’s systems (pretend bank in the demo)')
}

/** A check that has just finished, in the audit trail's words. */
function checkAction(c: CaseFile, i: number): string {
  const check = c.checks[i]
  const ok = check.state === 'done'
  switch (check.kind) {
    case 'account':
      return ok ? 'Found the account' : 'Account not found'
    case 'statement':
      return ok ? 'Found the transaction' : 'Transaction not found on the statement'
    case 'network':
      if (c.checks.slice(0, i).some((k) => k.kind === 'network')) return ok ? 'Raised a dispute with the other bank' : 'Couldn’t raise a dispute'
      return ok ? 'Payment network answered' : 'No clear answer from the payment network'
    case 'atm-log':
      return ok ? 'Read the ATM journal' : 'ATM journal: cash given out'
    case 'duplicate':
      return ok ? 'Found the duplicate debit' : 'No clear duplicate'
    case 'card':
      return ok ? 'Blocked the card' : 'Couldn’t block the card'
    case 'refund':
      if (!ok) return 'The refund didn’t go through'
      return c.action?.approvedBy ? 'Paid the refund back' : 'Reversed the duplicate'
    case 'ticket':
      return ok ? 'Opened a complaint ticket' : 'Couldn’t open a complaint ticket'
  }
}

/** The case file as it now stands (one step of `investigate`, or an approval): each check that has
 *  finished goes in the audit trail; the ticket makes it submitted (the complaints system
 *  acknowledged it); and once it is known how it ends, Assisa says so. At the kiosk, before the ID
 *  check, she only says it will be ready at the desk. */
export function applyCase(r: AssistedRequest, c: CaseFile, now = Date.now()): AssistedRequest {
  const before = r.caseFile
  let next: AssistedRequest = { ...r, caseFile: c }
  c.checks.forEach((check, i) => {
    const was = before?.checks[i]
    if (check.state === 'checking' || (was && was.kind === check.kind && was.state === check.state)) return
    next = addAudit(next, CASE_ACTOR, checkAction(c, i), check.fact ? maskNumbers(check.fact) : undefined)
  })
  if (c.ticket && !before?.ticket) {
    next = addAudit({ ...next, status: 'submitted', reference: c.ticket, referenceSource: 'sandbox' }, 'Complaints system (pretend bank)', 'Acknowledged', `Ticket ${c.ticket}`)
  }
  if (c.outcome && !before?.outcome && c.state !== 'checking') {
    if (c.state === 'approval') next = addAudit(next, CASE_ACTOR, 'Prepared a refund for approval', naira(c.action?.amount ?? c.txn?.amount ?? 0))
    if (c.state === 'staff') next = addAudit(next, CASE_ACTOR, 'Handed to a staff member', c.reason ? maskNumbers(c.reason) : undefined)
    // At the kiosk, before the ID check, she says nothing that is on the account: one closing line,
    // with the ticket on the card. The desk only when the next step needs their ID (needsDesk);
    // otherwise they may go, and she says how the bank will reach them, from what they gave.
    next = addMessages(next, 'assistant', [unverifiedAtKiosk(r) ? kioskClosing(r, c) : outcomeLine(c, toOf(r), now, L)])
  }
  return next
}

/** Her one closing line at the kiosk, before the ID check. */
export function kioskClosing(r: AssistedRequest, c: CaseFile): string {
  const to = toOf(r)
  if (needsDesk(c)) {
    if (urgentForStaff(c)) return L.caseSayAtDeskNow({ to })
    return c.action?.kind === 'block-card' && c.action.byAssisa ? L.caseSaySafeNow({ to }) : L.caseSayAtDesk({ to })
  }
  if (r.values.phone?.value?.trim()) return L.caseSayCanGoPhone({ to })
  if (r.values.email?.value?.trim()) return L.caseSayCanGoEmail({ to })
  return L.caseSayCanGoKeep({ to })
}

/** A decision made on the server (here, on another screen, or by a one-tap link): its case file,
 *  and its line in the audit trail, which the server wrote (`audit`: that line, or the whole trail as
 *  the server has it). Each line once, however often it arrives. */
export function applyDecision(r: AssistedRequest, c: CaseFile, audit: readonly AuditEvent[]): AssistedRequest {
  return { ...r, caseFile: c, audit: mergeAudit(r.audit, audit) }
}

/** Which cases on this screen were seen waiting for a decision, and which customers were told it. */
export type DecisionsSeen = { waiting: Set<string>; told: Set<string> }

/** True once, when a case this screen saw waiting has been decided (here, on another screen, or by a
 *  link): Assisa should tell the customer now (sayDecision). A case that never waited (Assisa did it
 *  all alone) has nothing more to tell. */
export function decisionToTell(r: AssistedRequest, seen: DecisionsSeen): boolean {
  const state = r.caseFile?.state
  if (state === 'approval') seen.waiting.add(r.id)
  if ((state !== 'done' && state !== 'staff') || !seen.waiting.has(r.id) || seen.told.has(r.id)) return false
  seen.told.add(r.id)
  return true
}

/** What she tells the customer once a staff member has decided: the money is back, or the staff
 *  member takes it from here. Said only by the screen the customer is in front of. */
export function sayDecision(r: AssistedRequest): AssistedRequest {
  const c = r.caseFile
  const to = toOf(r)
  if (c?.state === 'done' && c.outcome === 'refunded') return addMessages(r, 'assistant', [L.caseSayApproved({ to, amount: naira(c.action?.amount ?? c.txn?.amount ?? 0) })])
  if (c?.state === 'staff') return addMessages(r, 'assistant', [c.ticket ? L.caseSayStaffTakes({ to, ticket: c.ticket }) : L.caseSayStaffNoTicket({ to })])
  return r
}

/** The checks stopped (something failed on the way): a staff member takes over, and she says so. */
export function caseStopped(r: AssistedRequest, now = Date.now()): AssistedRequest {
  const was = r.caseFile ?? { state: 'checking' as const, checks: [], startedAt: now }
  if (was.state !== 'checking') return r
  const c: CaseFile = { ...was, state: 'staff', outcome: 'with-staff', reason: 'Assisa couldn’t finish looking into it: a staff member takes over', doneAt: now }
  const next = addAudit({ ...r, caseFile: c }, CASE_ACTOR, 'Stopped looking into the complaint', 'Handed to a staff member')
  return addMessages(next, 'assistant', [c.ticket ? L.caseSayWithStaff({ to: toOf(r), ticket: c.ticket }) : L.caseSayStaffNoTicket({ to: toOf(r) })])
}
