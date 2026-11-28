// After the form: Assisa looks into the complaint the way a customer care representative does.
// She finds the account, finds the transaction on the statement, asks the system that knows what
// happened to it (the payment network, the ATM's journal), then prepares what should happen next for
// a staff member to confirm. On "watch" (every bank's starting point, policy.ts) she changes nothing
// at the bank by herself: no money moved, no card blocked, no dispute raised. Every step is kept in
// the case file, so the customer can watch it happen and the staff member can see exactly what was
// checked.
//
// The case file is saved to the server and shown on screens: it never holds a full account number,
// a PIN, a BVN or anything secret. Accounts and cards appear by their last 4 digits only.

import type { AssistedRequest, CaseCheck, CaseCheckKind, CaseFile, NetworkStatus } from '../../types.ts'
import type { BankSystem, Txn } from '../bank/bankSystem.ts'
import { createPretendBank, type CaseStory } from '../bank/pretendBank.ts'
import { formOf, isComplaint } from '../../data/forms.ts'
import { URGENT } from '../case/caseRules.ts'
import { mayAct, POLICY, type Policy } from './policy.ts'

/** Demo only: what the pretend bank's systems will answer, chosen by the staff member before the
 *  customer confirms (like "the mock bank system will…"). `bank`: whatever the made-up account holds. */
export type DemoAnswer = 'bank' | NetworkStatus | 'atm-dispensed' | 'atm-not-dispensed' | 'not-found'

export type InvestigateOptions = {
  bank?: BankSystem
  policy?: Policy
  demo?: DemoAnswer
  /** Milliseconds between steps, so the customer can follow it (0 in tests). */
  pace?: number
  now?: () => number
}

const HOUR = 3_600_000
const DAY = 24 * HOUR
const COMPLAINTS = ['Unrecognised debit', 'Debited twice', 'Transfer not received', 'ATM debited, no cash', 'Someone tricked me (scam)']

// ── Reading the confirmed form ─────────────────────────────────────────────────────────────────────
const valueOf = (r: AssistedRequest, key: string): string | undefined => {
  const v = r.values[key]
  return v && !v.skipped && v.value.trim() ? v.value.trim() : undefined
}
const digits = (s: string | undefined) => (s ?? '').replace(/\D/g, '')
const amountOf = (s: string | undefined) => {
  const n = Number((s ?? '').replace(/[^\d.]/g, ''))
  return Number.isFinite(n) && n > 0 ? n : undefined
}
const dateStart = (iso: string | undefined): number | undefined => {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() : undefined
}
const midnight = (ms: number) => {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/** What the customer told Assisa, as the bank's systems need it. */
export function storyOf(r: AssistedRequest): CaseStory {
  return {
    complaintType: valueOf(r, 'complaintType'),
    amount: amountOf(valueOf(r, 'amount')),
    date: valueOf(r, 'txnDate'),
    txnType: valueOf(r, 'txnType'),
    channel: valueOf(r, 'channel'),
    resolution: valueOf(r, 'resolution'),
    txnRef: valueOf(r, 'txnRef'),
  }
}

// ── Plain words for staff ──────────────────────────────────────────────────────────────────────────
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** ₦250,000 */
export const naira = (n: number) => `₦${n.toFixed(Number.isInteger(n) ? 0 : 2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`
/** "Account ••••6789": the last 4 digits only. */
export const masked = (last4: string) => `••••${last4}`

/** "Tue 10 Nov" */
const dayName = (ms: number) => {
  const d = new Date(ms)
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`
}
/** "3:12 pm" */
const clock = (ms: number) => {
  const d = new Date(ms)
  const h = d.getHours() % 12 || 12
  return `${h}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'am' : 'pm'}`
}
/** "yesterday 3:12 pm", "today 8:14 am", "Mon 9 Nov, 1:05 pm" */
export function when(ms: number, now: number): string {
  const days = Math.round((midnight(now) - midnight(ms)) / DAY)
  if (days === 0) return `today ${clock(ms)}`
  if (days === 1) return `yesterday ${clock(ms)}`
  return `${dayName(ms)}, ${clock(ms)}`
}

/** "₦250,000 transfer to ADEBAYO K. (Lagoon Bank)", "₦18,500 card payment at GOODLIFE MART LEKKI" */
function lineWords(t: Txn): string {
  switch (t.type) {
    case 'Transfer':
      return `${naira(t.amount)} transfer to ${t.to ?? 'another account'}${t.toBank ? ` (${t.toBank})` : ''}`
    case 'ATM withdrawal':
      return `${naira(t.amount)} ATM withdrawal${t.atm ? ` at ${t.atm}` : ''}`
    case 'Card payment':
      return `${naira(t.amount)} card payment${t.to ? ` at ${t.to}` : ''}`
    case 'Bill or airtime payment':
      return `${naira(t.amount)} payment to ${t.to ?? 'a biller'}`
    default:
      return `${naira(t.amount)} debit${t.to ? ` to ${t.to}` : ''}`
  }
}
const plural = (t: Txn) => (t.type === 'Card payment' ? 'card payments' : t.type === 'Transfer' ? 'transfers' : 'debits')

/** A card debit: one the card can stop (shop, web, ATM). */
const byCard = (t: Txn) => t.type === 'Card payment' || t.type === 'ATM withdrawal' || t.channel === 'POS terminal' || t.channel === 'ATM'

/** The customer's debit on the statement: the amount exactly, within a day of the date they gave;
 *  the nearest day wins, then the type and channel they said, then the reference they read out. */
function findDebit(lines: Txn[], story: CaseStory, day: number): Txn | undefined {
  const ref = digits(story.txnRef)
  const score = (t: Txn) =>
    Math.abs(Math.round((midnight(t.at) - day) / DAY)) * 10 - (story.txnType === t.type ? 2 : 0) - (story.channel === t.channel ? 1 : 0) - (ref && t.sessionId === ref ? 100 : 0)
  return lines
    .filter((t) => t.direction === 'debit' && t.amount === story.amount && Math.abs(Math.round((midnight(t.at) - day) / DAY)) <= 1)
    .sort((a, b) => score(a) - score(b) || a.at - b.at)[0]
}

/** The same payment again: same amount, same shop or person, same type, within 10 minutes. */
const findTwin = (lines: Txn[], t: Txn) =>
  lines.find((o) => o.id !== t.id && o.direction === 'debit' && o.amount === t.amount && o.to === t.to && o.type === t.type && Math.abs(o.at - t.at) <= 10 * 60_000)

const caseTxn = (t: Txn): NonNullable<CaseFile['txn']> => {
  const txn: NonNullable<CaseFile['txn']> = { id: t.id, amount: t.amount, at: t.at, channel: t.channel }
  if (t.to) txn.to = t.to
  if (t.toBank) txn.toBank = t.toBank
  if (t.sessionId) txn.sessionId = t.sessionId
  if (t.atm) txn.atm = t.atm
  return txn
}

/** How the complaint ends, applied to the case file once the ticket is logged. */
type Ending = Pick<CaseFile, 'state' | 'reason' | 'due' | 'action'> & { outcome: NonNullable<CaseFile['outcome']> }
const toStaff = (reason: string, outcome: Ending['outcome'] = 'with-staff'): Ending => ({ outcome, state: 'staff', reason })

const OUTCOME_WORDS: Record<Ending['outcome'], string> = {
  'refund-ready': 'refund prepared, waiting for approval',
  refunded: 'money paid back',
  'already-back': 'already reversed by the bank',
  'went-through': 'received by the other bank',
  'dispute-raised': 'dispute raised with the other bank',
  'card-blocked': 'card blocked, with the fraud team',
  'not-found': 'transaction not found, with staff',
  'with-staff': 'with staff',
}

/** A confirmed transaction complaint Assisa can look into: the complaint form, confirmed by the
 *  customer, with an account number, amount and date, a type other than "Something else", and no
 *  case file yet. Anything else stays with the staff member, as today. */
export function canInvestigate(r: AssistedRequest): boolean {
  if (!isComplaint(formOf(r)) || r.example || r.caseFile) return false
  if (r.confirmedVersion === null || r.confirmedVersion !== r.version) return false
  const type = valueOf(r, 'complaintType')
  if (!type || !COMPLAINTS.includes(type)) return false
  return Boolean(valueOf(r, 'accountNumber') && amountOf(valueOf(r, 'amount')) && dateStart(valueOf(r, 'txnDate')) !== undefined)
}

/** Look into the complaint, step by step: each yield is the whole case file so far (a new check
 *  starting, a check done, the outcome). The last one has the outcome and state. */
export async function* investigate(r: AssistedRequest, options?: InvestigateOptions): AsyncGenerator<CaseFile> {
  const now = options?.now ?? Date.now
  const policy = options?.policy ?? POLICY
  const pace = options?.pace ?? 900
  const story = storyOf(r)
  const bank = options?.bank ?? createPretendBank({ story, demo: options?.demo, now })
  const accountNumber = digits(valueOf(r, 'accountNumber'))
  const last4 = accountNumber.slice(-4)
  const keyFor = (txnId: string) => `${r.idempotencyKey}:${txnId}`
  const pause = async () => {
    if (pace > 0) await new Promise((resolve) => setTimeout(resolve, pace))
  }

  // Every change makes a new case file, so each one yielded stays as it was.
  let c: CaseFile = { state: 'checking', checks: [], startedAt: now() }
  const start = (kind: CaseCheckKind) => (c = { ...c, checks: [...c.checks, { kind, state: 'checking', at: now() }] })
  const end = (state: CaseCheck['state'], fact: string, patch: Partial<CaseFile> = {}) => {
    const checks = c.checks.slice()
    checks[checks.length - 1] = { ...checks[checks.length - 1], state, fact, at: now() }
    return (c = { ...c, ...patch, checks })
  }
  const withTxn = (patch: Partial<NonNullable<CaseFile['txn']>>) => ({ txn: { ...c.txn!, ...patch } })
  // The account's card, by its last 4 digits (found with the account), for a card to be blocked.
  let cardEnd: string | undefined
  const prepareRefund = (kind: 'refund' | 'reverse-duplicate', t: Txn): Ending => ({
    outcome: 'refund-ready',
    state: 'approval',
    action: { kind, amount: t.amount, byAssisa: false },
    due: now() + policy.hours.refund * HOUR,
  })

  // ── Transfer not received: ask the payment network ──
  async function* transfer(t: Txn): AsyncGenerator<CaseFile, Ending> {
    if (!t.sessionId) return toStaff('The statement shows no session ID for this transfer: a staff member asks NIBSS')
    yield start('network')
    await pause()
    const answer = await bank.network(t.sessionId)
    const net = withTxn({ network: answer.status })
    const other = t.toBank ?? 'the other bank'
    switch (answer.status) {
      case 'credited':
        yield end('done', `NIBSS: ${other} received it (response ${answer.code}), session ${t.sessionId}`, net)
        await pause()
        return { outcome: 'went-through', state: 'done' }
      case 'failed-refunded': {
        const later = await bank.statement(accountNumber, t.at, now())
        const back = later.find((l) => l.direction === 'credit' && l.reverses === t.id)
        yield end('done', `NIBSS: not credited (response ${answer.code}); reversed to the account${back ? ` ${when(back.at, now())}` : ''}`, net)
        await pause()
        return { outcome: 'already-back', state: 'done' }
      }
      case 'failed':
        yield end('done', `NIBSS: not credited (response ${answer.code}), not reversed`, net)
        await pause()
        return prepareRefund('refund', t)
      default: {
        yield end('problem', `NIBSS: no clear answer from ${other} (status ${answer.code})`, net)
        await pause()
        // On watch a dispute with another bank is a staff member's to raise: she says so, and why.
        if (!mayAct(policy)) return toStaff(`NIBSS gave no clear answer from ${other}: Assisa suggests a dispute through NIBSS, for a staff member to raise`)
        yield start('network')
        await pause()
        const { ref } = await bank.raiseDispute(t.sessionId, keyFor(t.id))
        const at = now()
        yield end('done', `Dispute raised with ${other} through NIBSS · ${ref}`, { action: { kind: 'dispute', amount: t.amount, byAssisa: true, ref, at } })
        await pause()
        return { outcome: 'dispute-raised', state: 'done', due: at + policy.hours.dispute * HOUR }
      }
    }
  }

  // ── A scam: someone talked them into sending the money, or into giving their details away ──
  // The card is compromised the moment the details left, so stop it first — then the fraud team looks
  // into where the money went. Nobody at the desk can undo a transfer faster than the card can be
  // closed, which is why this one acts at once where the bank lets her.
  async function* scam(): AsyncGenerator<CaseFile, Ending> {
    if (!mayAct(policy) || !policy.blockCardAlone) {
      return toStaff(`${URGENT}block the card${cardEnd ? ` ending ${cardEnd}` : ''} now (someone has the customer’s details), then pass it to the fraud team`)
    }
    yield start('card')
    await pause()
    const { last4: card } = await bank.blockCard(accountNumber)
    const at = now()
    yield end('done', `Card ${masked(card)} blocked: no more payments can go through on it`, { action: { kind: 'block-card', amount: story.amount ?? 0, byAssisa: true, card, at } })
    await pause()
    return { outcome: 'card-blocked', state: 'done', due: at + policy.hours.fraud * HOUR }
  }

  // ── ATM debited, no cash: read the ATM's journal ──
  async function* atm(t: Txn): AsyncGenerator<CaseFile, Ending> {
    yield start('atm-log')
    await pause()
    const journal = await bank.atmJournal(t.id)
    if (journal.dispensed) {
      yield end('problem', `ATM ${journal.atm} journal: cash given out`, withTxn({ atm: journal.atm }))
      await pause()
      return toStaff('The ATM’s journal says it gave out the cash: a staff member reviews it with the customer (camera footage)')
    }
    yield end('done', `ATM ${journal.atm} journal: no cash given out`, withTxn({ atm: journal.atm }))
    await pause()
    return prepareRefund('refund', t)
  }

  // ── Debited twice: find the second debit and see which one the shop collected ──
  async function* twice(t: Txn, lines: Txn[]): AsyncGenerator<CaseFile, Ending> {
    yield start('duplicate')
    await pause()
    const twin = findTwin(lines, t)
    if (!twin) {
      yield end('problem', `Only one ${lineWords(t)} on the statement`)
      await pause()
      return toStaff('The statement shows the payment only once: a staff member goes through it with the customer', 'not-found')
    }
    const pair = [t, twin].sort((a, b) => a.at - b.at)
    const gap = Math.max(1, Math.round((pair[1].at - pair[0].at) / 60_000))
    const settled = bank.settled ? await bank.settled(pair.map((p) => p.id)) : [pair[0].id]
    const uncollected = pair.filter((p) => !settled.includes(p.id))
    const what = `Two ${naira(t.amount)} ${plural(t)} to ${t.to ?? 'the same place'}, ${gap} min apart`
    if (uncollected.length !== 1) {
      yield end('problem', `${what}; the shop settled both`)
      await pause()
      return toStaff('The shop collected both payments: a staff member checks with the customer whether they were two purchases')
    }
    const dup = uncollected[0]
    yield end('done', `${what}; the shop settled one`, { txn: caseTxn(dup) })
    await pause()
    // Moving money back is a staff member's to approve: always on watch, and over the limit when acting.
    if (!mayAct(policy) || policy.reverseDuplicateAloneUpTo <= 0 || dup.amount > policy.reverseDuplicateAloneUpTo) return prepareRefund('reverse-duplicate', dup)
    // Acting, and a clear duplicate under the bank's limit: Assisa reverses it alone.
    yield start('refund')
    await pause()
    const { ref } = await bank.refund(accountNumber, dup.id, dup.amount, keyFor(dup.id))
    const at = now()
    yield end('done', `${naira(dup.amount)} reversed to the account · ${ref}`, { action: { kind: 'reverse-duplicate', amount: dup.amount, byAssisa: true, ref, at } })
    await pause()
    return { outcome: 'refunded', state: 'done' }
  }

  // ── Unrecognised debit: stop the card first, then the fraud team looks into it ──
  async function* unrecognised(t: Txn): AsyncGenerator<CaseFile, Ending> {
    const askedToBlock = story.resolution === 'Block my card and investigate'
    if (!byCard(t) && !askedToBlock) return toStaff(`It was a ${t.type.toLowerCase()} on the ${t.channel.toLowerCase()}, not the card: the fraud team checks the sign-in and device, with a staff member`)
    // On watch (or where the bank keeps this for staff) she doesn't touch the card: she says it is
    // urgent, and a staff member blocks it.
    if (!mayAct(policy) || !policy.blockCardAlone) {
      return toStaff(`${URGENT}block the card${cardEnd ? ` ending ${cardEnd}` : ''} now (the customer doesn’t recognise this debit), then pass it to the fraud team`)
    }
    yield start('card')
    await pause()
    const { last4: card } = await bank.blockCard(accountNumber)
    const at = now()
    yield end('done', `Card ${masked(card)} blocked: no more payments can go through on it`, { action: { kind: 'block-card', amount: t.amount, byAssisa: true, card, at } })
    await pause()
    return { outcome: 'card-blocked', state: 'done', due: at + policy.hours.fraud * HOUR }
  }

  async function* playbook(): AsyncGenerator<CaseFile, Ending> {
    // Every complaint: find the account, then the debit on the statement.
    yield start('account')
    await pause()
    const account = await bank.account(accountNumber)
    if (!account) {
      yield end('problem', `No account ending ${last4 || '(none given)'} at the bank`)
      await pause()
      return toStaff(`The bank has no account ending ${last4}: a staff member checks the number with the customer`)
    }
    cardEnd = account.card?.last4
    yield end('done', `Account ${masked(account.last4)} · ${account.name} · ${account.card ? `card ${masked(account.card.last4)}` : 'no debit card'}`)
    await pause()

    yield start('statement')
    await pause()
    const day = dateStart(story.date) ?? midnight(now())
    const lines = await bank.statement(accountNumber, day - DAY, day + 2 * DAY)
    const t = findDebit(lines, story, day)
    if (!t) {
      const words = `No ${naira(story.amount ?? 0)} debit within a day of ${dayName(day)}`
      yield end('problem', `${words} on the statement`)
      await pause()
      return toStaff(`${words}: a staff member goes through the statement with the customer`, 'not-found')
    }
    yield end('done', `${lineWords(t)}, ${when(t.at, now())}`, { txn: caseTxn(t) })
    await pause()

    switch (story.complaintType) {
      case 'Transfer not received':
        return yield* transfer(t)
      case 'ATM debited, no cash':
        return yield* atm(t)
      case 'Debited twice':
        return yield* twice(t, lines)
      case 'Unrecognised debit':
        return yield* unrecognised(t)
      case 'Someone tricked me (scam)':
        return yield* scam()
      default:
        return toStaff('Assisa doesn’t look into this kind of complaint: a staff member takes over')
    }
  }

  let ending: Ending
  try {
    ending = yield* playbook()
  } catch {
    // A bank system that didn't answer: say so, and hand it to a person.
    const last = c.checks[c.checks.length - 1]
    if (last?.state === 'checking') yield end('problem', 'The bank’s system didn’t answer')
    ending = toStaff('The bank’s system didn’t answer: a staff member takes over')
  }

  // Always: log the complaint, so the customer leaves with a reference.
  yield start('ticket')
  await pause()
  const what = [story.complaintType, story.amount ? naira(story.amount) : undefined, story.date ? dayName(dateStart(story.date) ?? now()) : undefined, OUTCOME_WORDS[ending.outcome]]
  let ticket: string | undefined
  try {
    ticket = (await bank.openTicket(r.id, what.filter(Boolean).join(' · '))).ticket
  } catch {
    ticket = undefined
  }
  const finished = ending.state === 'done' || ending.state === 'staff'
  yield end(ticket ? 'done' : 'problem', ticket ? `Complaint logged · ${ticket}` : 'The complaints system didn’t answer: log it by hand', {
    ...(ticket ? { ticket } : {}),
    ...ending,
    ...(finished ? { doneAt: now() } : {}),
  })
}

/** A staff member approves the prepared refund: the bank pays it back, and the case is done. */
export async function approveCase(r: AssistedRequest, by: string, options?: InvestigateOptions): Promise<CaseFile> {
  const c = r.caseFile
  if (!c) throw new Error('This request has no case to approve')
  if (c.state !== 'approval' || !c.txn || !c.action) return c
  const now = options?.now ?? Date.now
  const bank = options?.bank ?? createPretendBank({ story: storyOf(r), demo: options?.demo, now })
  const amount = c.action.amount ?? c.txn.amount
  let ref: string
  try {
    // The same key every time: approving twice never pays twice.
    ref = (await bank.refund(digits(valueOf(r, 'accountNumber')), c.txn.id, amount, `${r.idempotencyKey}:${c.txn.id}`)).ref
  } catch {
    return { ...c, checks: [...c.checks, { kind: 'refund', state: 'problem', fact: 'The bank’s system didn’t answer: try again (it never pays twice)', at: now() }] }
  }
  const at = now()
  return {
    ...c,
    outcome: 'refunded',
    state: 'done',
    action: { ...c.action, approvedBy: by, ref, at },
    checks: [...c.checks, { kind: 'refund', state: 'done', fact: `${naira(amount)} paid back to the account · approved by ${by.replace(/^A staff member/, 'a staff member')} · ${ref}`, at }],
    doneAt: at,
  }
}

/** A staff member chooses to handle it themselves: nothing is paid, and the case is theirs. */
export function declineCase(c: CaseFile, by: string, now?: number): CaseFile {
  if (c.state !== 'approval') return c
  const at = now ?? Date.now()
  return {
    ...c,
    state: 'staff',
    outcome: 'with-staff',
    reason: 'A staff member chose to handle it',
    ...(c.action ? { action: { ...c.action, declinedBy: by } } : {}),
    doneAt: at,
  }
}
