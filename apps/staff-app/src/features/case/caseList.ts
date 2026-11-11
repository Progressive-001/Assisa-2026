// The console's lists of cases: the dashboard's "Needs you", its "Assisa today" line and its
// "Recent" feed, and the requests list's filters. Pure: nothing here touches React.

import type { AssistedRequest, Status } from '../../types'
import { DESK_STAGE, deskStage, idQueue, type QueueGroup } from '../kiosk/desk'
import { STATUS } from '../../lib/format'
import { CASE_STATE, caseSolved, medianSolve, naira, outcomeShort, spanWords, unverifiedAtKiosk, withTeam } from './caseWords'

/** The requests list's filters: by status, or by where Assisa's case is. */
export type Filter = Status | 'all' | 'id-check' | 'approval' | 'solved' | 'team'
export const FILTERS: Filter[] = ['all', 'approval', 'solved', 'team', 'id-check', 'draft', 'pending', 'printed', 'failed', 'rejected', 'submitted']

export const filterLabel = (f: Filter) => {
  if (f === 'all') return 'All'
  if (f === 'id-check') return DESK_STAGE['waiting-id'].label
  if (f === 'approval') return 'Needs approval'
  if (f === 'solved') return 'Solved'
  if (f === 'team') return 'With a team'
  return STATUS[f].label
}

/** "Waiting for ID check": kiosk forms on their way to the desk; "Draft": the rest of the drafts. */
export function fits(r: AssistedRequest, f: Filter): boolean {
  if (f === 'all') return true
  if (f === 'id-check') return deskStage(r) === 'waiting-id'
  if (f === 'approval') return r.caseFile?.state === 'approval'
  if (f === 'solved') return caseSolved(r.caseFile)
  if (f === 'team') return withTeam(r.caseFile)
  // A kiosk complaint Assisa looked into is logged already, but still waits for the ID check.
  return r.status === f && deskStage(r) !== 'waiting-id'
}

// The filter the dashboard's tiles open the list on, kept for this page only (never saved), so
// coming back from a request shows the same list.
let chosen: Filter = 'all'
export const chooseFilter = (f: Filter) => {
  chosen = f
}
export const chosenFilter = () => chosen

/** A row of "Needs your approval". `idFirst`: at the kiosk, the desk hasn't checked their ID yet. */
export type ApprovalRow = { request: AssistedRequest; since: number; idFirst: boolean }

/** Every case waiting for a staff member to approve, the longest wait first. Ready ones before
 *  those still waiting for the ID check. */
export function approvalRows(requests: AssistedRequest[]): ApprovalRow[] {
  return requests
    .filter((r) => !r.example && r.caseFile?.state === 'approval')
    .map((request): ApprovalRow => {
      const c = request.caseFile!
      return { request, since: c.checks[c.checks.length - 1]?.at ?? c.startedAt, idFirst: unverifiedAtKiosk(request) }
    })
    .sort((a, b) => Number(a.idFirst) - Number(b.idFirst) || a.since - b.since)
}

/** How many customers wait on a person: an ID check at the desk, or a refund to approve (one customer
 *  counted once, even when both). */
export function needingYou(requests: AssistedRequest[]): number {
  return requests.filter((r) => !r.example && (deskStage(r) === 'waiting-id' || r.caseFile?.state === 'approval')).length
}

/** Cases Assisa finished on her own today (no person needed): fixed, found, or a card blocked ("handled":
 *  a blocked card still goes to the fraud team). */
export function solvedAloneToday(requests: AssistedRequest[], now = Date.now()): number {
  const day = new Date(now).toDateString()
  return requests.filter((r) => {
    const c = r.caseFile
    return !r.example && c?.state === 'done' && !!c.doneAt && new Date(c.doneAt).toDateString() === day && (!c.action || c.action.byAssisa)
  }).length
}

/** The dashboard's headline: what needs this staff member, then what Assisa did without them. */
export function headline(requests: AssistedRequest[], now = Date.now()): string {
  const needs = needingYou(requests)
  const alone = solvedAloneToday(requests, now)
  const first = needs === 0 ? 'Nothing needs you right now.' : needs === 1 ? 'One customer needs you.' : `${needs} customers need you.`
  return alone ? `${first} Assisa handled ${alone === 1 ? 'one case' : `${alone} cases`} on her own today.` : first
}

/** The dashboard's tiles: what Assisa solved, what waits on a person, and how fast. Each opens the
 *  requests list on its filter. */
export type Tile = { label: string; note: string; filter: Filter; value: (requests: AssistedRequest[]) => number | string }

export const TILES: Tile[] = [
  { label: 'Solved by Assisa', note: 'Fixed, found or paid back. A refund counts once approved.', filter: 'solved', value: (rs) => rs.filter((r) => fits(r, 'solved')).length },
  { label: CASE_STATE.approval.label, note: 'Refunds Assisa prepared, waiting for a staff member.', filter: 'approval', value: (rs) => rs.filter((r) => fits(r, 'approval')).length },
  { label: 'With the fraud team or staff', note: 'A blocked card, a dispute, or a case a person carries on.', filter: 'team', value: (rs) => rs.filter((r) => fits(r, 'team')).length },
  {
    label: 'Median time to solve',
    note: 'From Assisa starting to look into it to done.',
    filter: 'solved',
    value: (rs) => {
      const ms = medianSolve(rs.map((r) => r.caseFile))
      return ms === undefined ? '—' : spanWords(ms)
    },
  },
]

// ── The dashboard's inbox: who needs a person, what Assisa did today, what happened lately ──

/** "just now", "4 min", "1 h 5 min": how long a customer has waited. */
export function waitWords(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60_000))
  if (min < 1) return 'just now'
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`
}

/** What a customer needs from a staff member: an approval, an ID check, or the ID check and then the approval. */
export type NeedKind = 'approve' | 'check-id' | 'check-then-approve'

/** One customer in "Needs you". `group`: whose they are (an ID check for another staff member is "others"). */
export type NeedRow = { request: AssistedRequest; kind: NeedKind; group: QueueGroup; since: number; amount?: number }

/** The money in a case, or the amount the customer gave. */
export function amountOf(r: AssistedRequest): number | undefined {
  const c = r.caseFile
  const n = c?.action?.amount ?? c?.txn?.amount ?? Number(r.values.amount?.value ?? NaN)
  return Number.isFinite(n) ? n : undefined
}

/** "Needs you": the ID checks and the approvals in one list, one row per customer. The longest wait
 *  first; customers waiting for another staff member last. */
export function needsYou(requests: AssistedRequest[], me: { name: string } | null): NeedRow[] {
  const ids = new Map(idQueue(requests, me).map((q) => [q.request.id, q]))
  const rows: NeedRow[] = approvalRows(requests).map((a) => {
    const q = ids.get(a.request.id)
    ids.delete(a.request.id)
    return { request: a.request, kind: a.idFirst ? 'check-then-approve' : 'approve', group: q?.group ?? 'anyone', since: Math.min(a.since, q?.since ?? a.since), amount: amountOf(a.request) }
  })
  for (const q of ids.values()) rows.push({ request: q.request, kind: 'check-id', group: q.group, since: q.since, amount: amountOf(q.request) })
  return rows.sort((a, b) => Number(a.group === 'others') - Number(b.group === 'others') || a.since - b.since)
}

/** "Take this one" is offered for a kiosk customer no one has taken yet. */
export const takeable = (row: NeedRow) => row.kind !== 'approve' && row.group === 'anyone' && row.request.channel === 'kiosk' && !row.request.assignedTo

/** The row's state in a few words: "Refund ready", "Check ID at the desk", "Check ID, then approve ₦20,000". */
export function needState(row: NeedRow): string {
  const c = row.request.caseFile
  const money = row.amount !== undefined ? ` ${naira(row.amount)}` : ''
  if (row.kind === 'approve') return c?.action?.kind === 'reverse-duplicate' ? 'Reversal ready' : 'Refund ready'
  if (row.kind === 'check-then-approve') return `Check ID, then approve${money}`
  if (!c) return 'Check ID at the desk'
  return `Check ID at the desk · ${c.state === 'checking' ? 'Assisa is checking' : outcomeShort(c)}`
}

/** How many customers need this staff member (not those waiting for someone else). */
export const needCount = (rows: NeedRow[]) => rows.filter((r) => r.group !== 'others').length

/** The dashboard's line under the greeting. */
export const needsLine = (n: number) => (n === 0 ? 'All clear' : n === 1 ? 'One customer needs you' : `${n} customers need you`)

const sameDay = (at: number | undefined, now: number) => at !== undefined && new Date(at).toDateString() === new Date(now).toDateString()

/** "Assisa today": handled on her own, money back to customers, the median time to solve, and how many
 *  went to a team. */
export type Today = { handled: number; returned: number; median?: number; team: number }

export function assisaToday(requests: AssistedRequest[], now = Date.now()): Today {
  const cases = requests.filter((r) => !r.example).map((r) => r.caseFile)
  const doneToday = cases.filter((c) => c?.state === 'done' && sameDay(c.doneAt, now))
  return {
    handled: solvedAloneToday(requests, now),
    returned: doneToday.reduce((sum, c) => sum + (c?.outcome === 'refunded' ? (c.action?.amount ?? c.txn?.amount ?? 0) : 0), 0),
    median: medianSolve(doneToday),
    team: cases.filter((c) => withTeam(c) && sameDay(c?.startedAt, now)).length,
  }
}

/** "₦950", "₦250k", "₦1.2m": money in a few characters. */
export function nairaShort(n: number): string {
  const one = (x: number) => (Math.round(x * 10) / 10).toString()
  if (n < 1000) return naira(n)
  if (n < 1_000_000) return `₦${one(n / 1000)}k`
  return `₦${one(n / 1_000_000)}m`
}

/** A kiosk form the customer started and never confirmed: not worth a line in "Recent". */
export const unfinishedAtKiosk = (r: AssistedRequest) => deskStage(r) === 'at-kiosk' && r.confirmedVersion === null

/** When anything last happened on a request. */
export const lastActivity = (r: AssistedRequest) => Math.max(r.createdAt, r.audit[r.audit.length - 1]?.at ?? 0, r.caseFile?.doneAt ?? 0)

/** "Recent": the latest requests, without examples or kiosk forms the customer never finished. */
export function recentFeed(requests: AssistedRequest[], n = 6): AssistedRequest[] {
  return requests
    .filter((r) => !r.example && !unfinishedAtKiosk(r))
    .sort((a, b) => lastActivity(b) - lastActivity(a))
    .slice(0, n)
}

/** "Kehinde O.": first name and last initial, or nothing yet. */
export function shortName(r: AssistedRequest): string {
  const words = r.values.customerName?.value?.trim().split(/\s+/).filter(Boolean) ?? []
  if (!words.length) return ''
  return words.length === 1 ? words[0] : `${words[0]} ${words[words.length - 1][0].toUpperCase()}.`
}
