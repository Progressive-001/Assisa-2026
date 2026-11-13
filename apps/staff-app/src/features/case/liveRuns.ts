// Assisa's live workspace: the cases she is working on right now (each a "run" with its steps, the
// bank system she is asking and how long it is taking), the ones she just finished, and the bank's
// systems she talks to. Pure: nothing here touches React or the store.

import type { AssistedRequest, CaseCheck, CaseFile } from '../../types'
import { mayAct, POLICY, type Policy } from '../resolve/policy'
import { liveLine, shortName } from './caseList'
import { accountEnd, naira, spanWords } from './caseWords'

const MIN = 60_000

/** How a step stands on the tracker. */
export type StepState = 'done' | 'current' | 'todo' | 'problem'
export type Step = { kind: CaseCheck['kind']; word: string; state: StepState }

/** Each bank system in a word or two. */
const WORD: Record<CaseCheck['kind'], string> = {
  account: 'Account',
  statement: 'Statement',
  network: 'NIBSS',
  'atm-log': 'ATM',
  duplicate: 'Duplicate',
  card: 'Card',
  refund: 'Reversal',
  ticket: 'Ticket',
}

/** The checks a complaint takes, as investigate.ts runs them. */
const PLAN: Record<string, CaseCheck['kind'][]> = {
  'Transfer not received': ['account', 'statement', 'network', 'ticket'],
  'ATM debited, no cash': ['account', 'statement', 'atm-log', 'ticket'],
  'Debited twice': ['account', 'statement', 'duplicate', 'ticket'],
  'Unrecognised debit': ['account', 'statement', 'card', 'ticket'],
}

/** The payment network asked a second time: a dispute with the other bank. */
const isDispute = (c: CaseFile, i: number) => c.checks[i].kind === 'network' && c.checks.slice(0, i).some((k) => k.kind === 'network')

/** The checks Assisa made herself (a refund a staff member approved later is not one of hers). */
const ownChecks = (c: CaseFile) => {
  const ticket = c.checks.findIndex((k) => k.kind === 'ticket')
  return ticket < 0 ? c.checks : c.checks.slice(0, ticket + 1)
}

/** The step tracker: the checks made so far, then (while she works) the ones still to come. */
export function stepTracker(r: AssistedRequest): Step[] {
  const c = r.caseFile
  if (!c) return []
  const made = ownChecks(c)
  const steps: Step[] = made.map((k, i) => ({
    kind: k.kind,
    word: isDispute(c, i) ? 'Dispute' : WORD[k.kind],
    state: k.state === 'checking' ? 'current' : k.state === 'problem' ? 'problem' : 'done',
  }))
  if (c.state !== 'checking') return steps
  const plan = PLAN[r.values.complaintType?.value ?? ''] ?? ['account', 'statement', 'ticket']
  for (const kind of plan) if (!made.some((k) => k.kind === kind)) steps.push({ kind, word: WORD[kind], state: 'todo' })
  return steps
}

/** "420 ms", "1.2 s". */
const took = (ms: number) => (ms < 1000 ? `${Math.max(1, Math.round(ms))} ms` : `${(ms / 1000).toFixed(1)} s`)

/** The call she made to a bank system, as a short monospace line, masked: "nibss.status(session …013)
 *  · 420 ms". `now` times a call still running. */
export function toolCall(r: AssistedRequest, now: number, i?: number): string {
  const c = r.caseFile
  if (!c || !c.checks.length) return ''
  const at = i ?? c.checks.length - 1
  const k = c.checks[at]
  const acct = accountEnd(r) ?? '····'
  const session = c.txn?.sessionId ? `session …${c.txn.sessionId.slice(-3)}` : 'session'
  const money = c.action?.amount ?? c.txn?.amount
  const call: Record<CaseCheck['kind'], string> = {
    account: `core.account(••••${acct})`,
    statement: `core.statement(••••${acct})`,
    network: isDispute(c, at) ? `nibss.dispute(${session})` : `nibss.status(${session})`,
    'atm-log': `atm.journal(${c.txn?.atm ?? 'atm'})`,
    duplicate: `core.match(${money !== undefined ? naira(money) : 'debit'} × 2)`,
    card: `cards.block(••••${c.action?.card ?? acct})`,
    refund: `core.${c.action?.approvedBy ? 'refund' : 'reverse'}(${money !== undefined ? naira(money) : ''})`,
    ticket: `complaints.open(${r.id})`,
  }
  const from = at > 0 ? c.checks[at - 1].at : c.startedAt
  const ms = k.state === 'checking' ? now - k.at : k.at - from
  return `${call[k.kind]} · ${k.state === 'checking' ? `${took(ms)}…` : took(ms)}`
}

/** How a finished run ended, in a few words: "Reversed ₦18,500", "Card blocked". */
export function outcomeWords(c: CaseFile): string {
  const money = c.action?.amount ?? c.txn?.amount
  const amount = money !== undefined ? ` ${naira(money)}` : ''
  if (c.state === 'approval') return `Refund ready${amount}`
  switch (c.outcome) {
    case 'refunded':
      return c.action?.approvedBy ? `Refunded${amount}` : `Reversed${amount}`
    case 'card-blocked':
      return 'Card blocked'
    case 'went-through':
      return 'Went through'
    case 'already-back':
      return 'Already back'
    case 'dispute-raised':
      return 'Dispute raised'
    case 'not-found':
      return 'Not found'
    default:
      return 'With staff'
  }
}

/** When Assisa finished her part: the ticket, or the last check. */
const finishedAt = (c: CaseFile) => ownChecks(c)[ownChecks(c).length - 1]?.at ?? c.startedAt

export type Run = {
  request: AssistedRequest
  running: boolean
  /** "Kehinde", or "A customer". */
  name: string
  channel: 'kiosk' | 'console'
  steps: Step[]
  /** What she is doing now, in words (a running case). */
  line: string
  /** The latest call to a bank system. */
  tool: string
  /** Milliseconds from starting to now (running) or to finishing. */
  elapsed: number
  /** How it ended, with the time it took: "Reversed ₦18,500 · 6 s" (finished). */
  outcome?: string
  tone?: 'good' | 'wait' | 'protect' | 'staff'
  at: number
}

/** A run on its own: the steps, the line, the call and the timer. */
export function runOf(r: AssistedRequest, now: number): Run {
  const c = r.caseFile!
  const running = c.state === 'checking'
  const end = running ? now : finishedAt(c)
  const tone = c.state === 'approval' ? 'wait' : c.outcome === 'card-blocked' ? 'protect' : c.state === 'staff' || c.outcome === 'dispute-raised' ? 'staff' : 'good'
  return {
    request: r,
    running,
    name: shortName(r).split(' ')[0] || 'A customer',
    channel: r.channel === 'kiosk' ? 'kiosk' : 'console',
    steps: stepTracker(r),
    line: running ? liveLine(r) : '',
    tool: toolCall(r, now),
    elapsed: Math.max(0, end - c.startedAt),
    ...(running ? {} : { outcome: `${outcomeWords(c)} · ${spanWords(end - c.startedAt)}`, tone }),
    at: running ? (c.checks[c.checks.length - 1]?.at ?? c.startedAt) : end,
  }
}

/** The live workspace's runs: every case being looked into now (the latest step first), then up to
 *  `finished` that ended in the last `withinMs`, the newest first. */
export function liveRuns(requests: AssistedRequest[], now: number, examples = false, finished = 3, withinMs = 60 * MIN): Run[] {
  const cases = requests.filter((r) => (examples || !r.example) && r.caseFile)
  const running = cases.filter((r) => r.caseFile!.state === 'checking').map((r) => runOf(r, now))
  const done = cases
    .filter((r) => r.caseFile!.state !== 'checking' && now - finishedAt(r.caseFile!) <= withinMs)
    .map((r) => runOf(r, now))
    .sort((a, b) => b.at - a.at)
    .slice(0, finished)
  return [...running.sort((a, b) => b.at - a.at), ...done]
}

/** "00:07", "12:45": a run's timer. */
export const clockWords = (ms: number) => {
  const s = Math.floor(Math.max(0, ms) / 1000)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

// ── The bank's systems ──

export type SystemId = 'core' | 'nibss' | 'atm' | 'cards' | 'complaints'
export const SYSTEMS: { id: SystemId; name: string; kinds: CaseCheck['kind'][] }[] = [
  { id: 'core', name: 'Core banking', kinds: ['account', 'statement', 'duplicate', 'refund'] },
  { id: 'nibss', name: 'NIBSS', kinds: ['network'] },
  { id: 'atm', name: 'ATM switch', kinds: ['atm-log'] },
  { id: 'cards', name: 'Card system', kinds: ['card'] },
  { id: 'complaints', name: 'Complaints', kinds: ['ticket'] },
]
const systemOf = (kind: CaseCheck['kind']) => SYSTEMS.find((s) => s.kinds.includes(kind))!.id

export type SystemToday = { id: SystemId; name: string; calls: number; lastAt?: number; health: 'ok' | 'down' }

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString()

/** Each system today: how many calls Assisa made to it, when it last answered, and whether its last
 *  answer was a failure to answer. */
export function systemsToday(requests: AssistedRequest[], now: number, examples = false): SystemToday[] {
  const checks = requests.flatMap((r) => ((examples || !r.example) && r.caseFile ? r.caseFile.checks : [])).filter((k) => sameDay(k.at, now))
  return SYSTEMS.map((s) => {
    const mine = checks.filter((k) => s.kinds.includes(k.kind)).sort((a, b) => a.at - b.at)
    const answered = mine.filter((k) => k.state !== 'checking')
    const last = answered[answered.length - 1]
    return { id: s.id, name: s.name, calls: mine.length, ...(last ? { lastAt: last.at } : {}), health: last && /didn’t answer/.test(last.fact ?? '') ? 'down' : 'ok' }
  })
}

/** The systems a running case is asking right now. */
export const activeSystems = (runs: Run[]): Set<SystemId> =>
  new Set(runs.flatMap((run) => (run.running ? run.request.caseFile!.checks.filter((k) => k.state === 'checking').map((k) => systemOf(k.kind)) : [])))

/** How far Assisa goes by herself, from the bank's rules, in one line. */
export function trustWords(policy: Policy = POLICY): string {
  if (!mayAct(policy)) return 'Watching · Assisa checks and prepares · a staff member confirms every action'
  const alone = [policy.reverseDuplicateAloneUpTo > 0 ? `reverses double charges up to ${naira(policy.reverseDuplicateAloneUpTo)}` : '', policy.blockCardAlone ? 'blocks cards' : ''].filter(Boolean)
  return `Acting within limits · ${alone.length ? `${alone.join(' and ')} alone` : 'asks a person for everything'} · refunds need a person`
}

// ── The demo's replay ──

/** An example run as it stands at `t`: the checks done by then, and the next one running. Always a
 *  new object; the run itself is never changed (and never reaches the store). Undefined before it
 *  starts. */
export function replayAt(run: AssistedRequest, t: number): AssistedRequest | undefined {
  const c = run.caseFile
  if (!c || t < c.startedAt) return undefined
  const own = ownChecks(c)
  const done = own.filter((k) => k.at <= t)
  if (done.length === own.length) return run
  const next = own[done.length]
  const from = done.length ? done[done.length - 1].at : c.startedAt
  const found = done.some((k) => k.kind === 'statement' && k.state === 'done')
  const caseFile: CaseFile = { state: 'checking', checks: [...done, { kind: next.kind, state: 'checking', at: from }], startedAt: c.startedAt, ...(found && c.txn ? { txn: c.txn } : {}) }
  return { ...run, status: 'draft', reference: undefined, caseFile }
}
