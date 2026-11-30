// What the case file says, in words: for the customer (their language, features/language/lines) and
// for staff (English). Pure: nothing here touches React. The case itself is found and worked by
// features/resolve; this only says it.

import type { AssistedRequest, CaseCheck, CaseFile, CaseOutcome } from '../../types'
import type { Lines } from '../language/lines'
import { canInvestigate, naira, type DemoAnswer } from '../resolve/investigate'
import { mayAct, POLICY } from '../resolve/policy'
import type { DecisionRefusal } from './casesApi'

export { naira }

const HOUR = 3_600_000
const DAY = 24 * HOUR
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Who approves a refund in the guest demo (there is no staff member). */
export const DEMO_APPROVER = 'You, at the desk (demo)'

/** Can Assisa look into this one? False too if the bank's side can't say (never throws). */
export function mayInvestigate(r: AssistedRequest): boolean {
  try {
    return canInvestigate(r)
  } catch {
    return false
  }
}

/** The case is over, as far as Assisa can take it: done, or with a staff member. */
export const caseSettled = (c: CaseFile | undefined) => !!c && (c.state === 'done' || c.state === 'staff')

/** At the kiosk before the desk has checked the customer's ID: their screen shows nothing of the account. */
export const unverifiedAtKiosk = (r: AssistedRequest) => r.channel === 'kiosk' && r.identity.state !== 'verified'

const midnight = (ms: number) => {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}
const hourWords = (d: Date) => {
  const h = d.getHours()
  const m = d.getMinutes()
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`
}

/** When to expect it, in plain words, rounded up to the hour: "tomorrow, 4 pm", "Friday, 10 am",
 *  "Monday 23 November, 9 am". */
export function dueWords(due: number, now: number, T: Pick<Lines, 'caseToday' | 'caseTomorrow' | 'caseDueAt'>): string {
  const d = new Date(due)
  if (d.getMinutes() || d.getSeconds() || d.getMilliseconds()) d.setMinutes(60, 0, 0)
  const days = Math.round((midnight(d.getTime()) - midnight(now)) / DAY)
  const day = days <= 0 ? T.caseToday : days === 1 ? T.caseTomorrow : days < 7 ? WEEKDAYS[d.getDay()] : `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`
  return T.caseDueAt({ day, time: hourWords(d) })
}

/** When the transaction happened: "yesterday, 3:12 pm", "Monday, 9 am", "3 November, 1:05 pm". */
export function whenWords(at: number, now: number, T: Pick<Lines, 'caseToday' | 'caseYesterday' | 'caseDueAt'>): string {
  const d = new Date(at)
  const days = Math.round((midnight(now) - midnight(at)) / DAY)
  const day = days <= 0 ? T.caseToday : days === 1 ? T.caseYesterday : days < 7 ? WEEKDAYS[d.getDay()] : `${d.getDate()} ${MONTHS[d.getMonth()]}`
  return T.caseDueAt({ day, time: hourWords(d) })
}

/** A person's name as the customer's screen shows it: first name and an initial ("ADEBAYO K."). A
 *  shop's name stays as it is. */
export function partName(name: string, person: boolean): string {
  const words = name.trim().split(/\s+/)
  if (!person || words.length < 2 || /^[A-Z]\.?$/i.test(words[words.length - 1])) return name.trim()
  return `${words[0]} ${words[words.length - 1][0].toUpperCase()}.`
}

/** Long numbers (a session ID, a full account number) cut to their last 4, for the audit trail. */
export const maskNumbers = (s: string) => s.replace(/\d{8,}/g, (d) => `••••${d.slice(-4)}`)

/** Which words a check takes: the payment network asked a second time is a dispute with the other bank. */
function isDispute(c: CaseFile, i: number) {
  const check = c.checks[i]
  return check.kind === 'network' && c.checks.slice(0, i).some((k) => k.kind === 'network')
}

/** A check in the customer's words: while it runs, once done, or when it found something wrong. */
export function stepWords(c: CaseFile, i: number, T: Pick<Lines, 'caseSteps' | 'caseStepDispute'>): string {
  const check = c.checks[i]
  const words = isDispute(c, i) ? T.caseStepDispute : T.caseSteps[check.kind]
  return words?.[check.state] ?? ''
}

/** How an outcome feels, for its colour and mark: good news, a wait, protected, or with a person. */
export type Tone = 'good' | 'wait' | 'protect' | 'staff'
export const TONE: Record<CaseOutcome, Tone> = {
  'refund-ready': 'wait',
  refunded: 'good',
  'already-back': 'good',
  'went-through': 'good',
  'dispute-raised': 'wait',
  'card-blocked': 'protect',
  'not-found': 'staff',
  'with-staff': 'staff',
}

/** Who approved it, as said in a sentence ("you, at the desk (demo)", "a staff member", "T. Bello"). */
export const byWords = (by: string) => (/^(A staff member|You)\b/.test(by) ? `${by[0].toLowerCase()}${by.slice(1)}` : by)

/** Why a refund is ready, as a key of `caseWhy`: a failed transfer, an ATM that didn't pay, a duplicate. */
export function whyKey(c: CaseFile): 'failed' | 'not-dispensed' | 'duplicate' {
  if (c.action?.kind === 'reverse-duplicate') return 'duplicate'
  if (c.txn?.atm && c.txn.network === undefined) return 'not-dispensed'
  return 'failed'
}

/** What Assisa says once she knows how it ends: the outcome, the ticket and, when there is one, the
 *  time to expect it, in plain words. `to`: ", Kehinde", or nothing. */
export function outcomeLine(c: CaseFile, to: string, now: number, T: Lines): string {
  const amount = naira(c.action?.amount ?? c.txn?.amount ?? 0)
  const ticket = c.ticket
  const due = c.due ? dueWords(c.due, now, T) : T.caseTomorrow
  const bank = c.txn?.toBank ?? 'the other bank'
  if (!ticket) return T.caseSayStaffNoTicket({ to })
  switch (c.outcome) {
    case 'refund-ready':
      return T.caseSayRefundReady({ to, why: T.caseWhy[whyKey(c)], amount, ticket, due })
    case 'refunded':
      return c.action?.approvedBy ? T.caseSayApproved({ to, amount }) : T.caseSayReversed({ to, amount, ticket })
    case 'already-back':
      return T.caseSayAlreadyBack({ to, amount, ticket })
    case 'went-through':
      return T.caseSayWentThrough({ to, amount, bank, ticket })
    case 'dispute-raised':
      return T.caseSayDispute({ to, amount, bank, ticket, due })
    case 'card-blocked':
      return T.caseSayCardBlocked({ to, card: c.action?.card ?? '', amount, ticket, due })
    case 'not-found':
      return T.caseSayNotFound({ to, ticket })
    default:
      return T.caseSayWithStaff({ to, ticket })
  }
}

// ── For staff (English) ────────────────────────────────────────────────────────────────────────

/** Each check, by the bank system it asks. */
export const STAFF_CHECK: Record<CaseCheck['kind'], string> = {
  account: 'Account',
  statement: 'Statement',
  network: 'Payment network (NIBSS)',
  'atm-log': 'ATM journal',
  duplicate: 'Duplicate check',
  card: 'Card system',
  refund: 'Refund',
  ticket: 'Complaints system',
}
export const staffCheckName = (c: CaseFile, i: number) => (isDispute(c, i) ? 'Dispute with the other bank' : STAFF_CHECK[c.checks[i].kind])

/** Where the case is, for staff. */
export const CASE_STATE: Record<CaseFile['state'], { label: string; hint: string }> = {
  checking: { label: 'Assisa is checking', hint: 'Assisa is checking the bank’s systems now. Each step shows here as it happens.' },
  approval: { label: 'Needs your approval', hint: 'Assisa prepared a refund. Moving money needs a staff member: check what she found, then approve it.' },
  done: { label: 'Done', hint: 'Assisa finished the case. The customer has been told.' },
  staff: { label: 'With you', hint: 'Assisa took it as far as she can. The rest is with you.' },
}

/** What each outcome means, for staff. */
export const STAFF_OUTCOME: Record<CaseOutcome, string> = {
  'refund-ready': 'Refund prepared, waiting for your approval',
  refunded: 'Money paid back to the customer',
  'already-back': 'Already reversed by the bank before the customer came in',
  'went-through': 'The other bank received it: give the customer the session ID',
  'dispute-raised': 'Dispute raised with the other bank',
  'card-blocked': 'Card blocked; the fraud team looks into the debit',
  'not-found': 'No matching transaction: go through the statement with the customer',
  'with-staff': 'With you',
}

/** What Assisa did alone or prepared, and under which of the bank's rules (features/resolve/policy.ts). */
export function ruleWords(c: CaseFile, policy = POLICY): { did: string; rule: string } | undefined {
  const a = c.action
  if (!a) return undefined
  const amount = a.amount !== undefined ? naira(a.amount) : ''
  if (a.kind === 'block-card') return { did: `Blocked card ••••${a.card ?? ''} at once`, rule: 'The bank’s rule: block the card straight away when the customer doesn’t recognise a card debit. It protects them.' }
  if (a.kind === 'dispute') return { did: `Raised a dispute with ${c.txn?.toBank ?? 'the other bank'}${a.ref ? ` · ${a.ref}` : ''}`, rule: 'Asking the other bank moves no money, so Assisa does it alone.' }
  if (a.byAssisa) return { did: `Reversed the duplicate ${amount}${a.ref ? ` · ${a.ref}` : ''}`, rule: `The bank’s rule: a clear duplicate up to ${naira(policy.reverseDuplicateAloneUpTo)} is reversed without waiting for a person.` }
  // Only a bank that lets Assisa act has a limit to be over; on watch every money move waits for a person.
  const over = mayAct(policy) && a.kind === 'reverse-duplicate' && a.amount !== undefined && a.amount > policy.reverseDuplicateAloneUpTo
  return {
    did: `Prepared a ${a.kind === 'reverse-duplicate' ? 'reversal' : 'refund'} of ${amount} for you to approve`,
    rule: `The bank’s rule: moving money back needs a staff member.${over ? ` It’s over the ${naira(policy.reverseDuplicateAloneUpTo)} Assisa may reverse alone.` : ''}`,
  }
}

/** The rule in one short line, for a list ("Moving money back needs a staff member."). */
export const ruleShort = (c: CaseFile) => {
  const rule = ruleWords(c)?.rule ?? ''
  const short = rule.replace(/^The bank’s rule: /, '')
  return short ? short[0].toUpperCase() + short.slice(1) : ''
}

/** The customer's account number, last 4 digits only. */
export const accountEnd = (r: AssistedRequest) => {
  const digits = r.values.accountNumber?.value?.replace(/\D/g, '') ?? ''
  return digits.length >= 4 ? digits.slice(-4) : undefined
}

/** What Assisa prepared, as the decision bar's headline: "Refund ₦250,000 to ••••6789". */
export function preparedWords(c: CaseFile, account?: string): string {
  const amount = naira(c.action?.amount ?? c.txn?.amount ?? 0)
  const to = account ? ` to ••••${account}` : ''
  return c.action?.kind === 'reverse-duplicate' ? `Reverse the duplicate ${amount}${to}` : `Refund ${amount}${to}`
}

/** Why a decision didn't go through, in words a staff member can act on. */
export const REFUSAL: Record<DecisionRefusal, string> = {
  'already-decided': 'Someone already decided this one.',
  'id-not-checked': 'Check the customer’s ID at the desk first.',
  'over-limit': 'This is above what you can approve. A manager must approve it.',
  'same-person': 'You helped this customer, so another staff member must approve it.',
  'link-not-valid': 'This link has expired or was already used. Open the case in the console.',
  'bank-down': 'The bank’s system didn’t answer. Safe to try again: it never pays twice.',
  'no-bank': 'No bank system is connected here, so nothing can be paid from Assisa. Handle it the bank’s usual way.',
}

/** Where a case is, in two or three words, for the requests list. */
export const OUTCOME_SHORT: Record<CaseOutcome, string> = {
  'refund-ready': 'Refund to approve',
  refunded: 'Refunded',
  'already-back': 'Already back',
  'went-through': 'Went through',
  'dispute-raised': 'Dispute raised',
  'card-blocked': 'Card blocked',
  'not-found': 'Not found',
  'with-staff': 'With staff',
}
export function outcomeShort(c: CaseFile | undefined): string | undefined {
  if (!c) return undefined
  if (c.state === 'checking') return 'Checking'
  if (c.state === 'approval') return 'Needs approval'
  return c.outcome ? OUTCOME_SHORT[c.outcome] : CASE_STATE[c.state].label
}

/** With the fraud team or a staff member: a person carries it on. */
export const withTeam = (c: CaseFile | undefined) => !!c && (c.state === 'staff' || c.outcome === 'card-blocked' || c.outcome === 'dispute-raised')

/** Solved: Assisa fixed it alone, found the money already back or gone through, or a staff member
 *  approved the refund she prepared. */
export const caseSolved = (c: CaseFile | undefined) => !!c && c.state === 'done' && !withTeam(c) && (!!c.action?.byAssisa || c.outcome === 'refunded' || c.outcome === 'went-through' || c.outcome === 'already-back')

/** "40 s", "4 min", "1 h 5 min". */
export function spanWords(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s} s`
  const min = Math.round(s / 60)
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`
}

/** The middle time from starting a case to done, over the done cases. Undefined with none. */
export function medianSolve(cases: (CaseFile | undefined)[]): number | undefined {
  const spans = cases.flatMap((c) => (c?.state === 'done' && c.doneAt !== undefined ? [c.doneAt - c.startedAt] : [])).sort((a, b) => a - b)
  if (!spans.length) return undefined
  const mid = Math.floor(spans.length / 2)
  return spans.length % 2 ? spans[mid] : (spans[mid - 1] + spans[mid]) / 2
}

/** The demo's answers from the pretend bank's systems, in plain words (staff panel). */
export const DEMO_ANSWERS: { id: DemoAnswer; label: string }[] = [
  { id: 'bank', label: 'Whatever the made-up account shows' },
  { id: 'failed', label: 'The transfer failed (not credited)' },
  { id: 'credited', label: 'The transfer reached the other bank' },
  { id: 'failed-refunded', label: 'The transfer failed and was already reversed' },
  { id: 'no-answer', label: 'No clear answer from the other bank' },
  { id: 'atm-not-dispensed', label: 'The ATM didn’t give out the cash' },
  { id: 'atm-dispensed', label: 'The ATM gave out the cash' },
  { id: 'not-found', label: 'The transaction isn’t on the statement' },
]

/** The guest demo's end: what Assisa did, in one title and one sentence. */
export function guestSolved(c: CaseFile): { title: string; line: string } {
  const a = c.action
  switch (c.outcome) {
    case 'refunded':
      if (a?.byAssisa) return { title: 'Assisa solved your complaint.', line: 'She found the double charge on your statement and reversed it herself, as the bank’s rules allow.' }
      return {
        title: 'Assisa solved your complaint.',
        line: `${c.txn?.atm && c.txn.network === undefined ? 'She read the ATM’s own record, saw no cash came out' : 'She asked the payment network, found the transfer had failed'}, prepared your refund, and a staff member approved it. The money is back.`,
      }
    case 'refund-ready':
      return { title: 'Assisa found the problem.', line: 'She prepared your refund for a staff member to approve.' }
    case 'card-blocked':
      return { title: 'Assisa protected your money.', line: 'She blocked your card at once and passed the debit to the fraud team, with a time to expect their answer.' }
    case 'went-through':
      return { title: 'Assisa found your money.', line: 'She confirmed with the payment network that it reached the other bank, with the session ID to prove it.' }
    case 'already-back':
      return { title: 'Assisa found your money.', line: 'She saw the bank had already put it back in your account.' }
    case 'dispute-raised':
      return { title: 'Assisa took it up with the other bank.', line: 'She raised a dispute for you, with a time to expect their answer.' }
    default:
      return { title: 'Assisa logged your complaint.', line: 'She checked the bank’s systems and handed it to a staff member, with everything she found.' }
  }
}
