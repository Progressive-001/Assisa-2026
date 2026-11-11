// The console's lists of cases: the dashboard's "Needs your approval" and its tiles, and the
// requests list's filters. Pure: nothing here touches React.

import type { AssistedRequest, Status } from '../../types'
import { DESK_STAGE, deskStage } from '../kiosk/desk'
import { STATUS } from '../../lib/format'
import { CASE_STATE, caseSolved, medianSolve, spanWords, unverifiedAtKiosk, withTeam } from './caseWords'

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
