// How the requests list and a request's page show a request: the customer's short name, the one
// chip, the list's views and search. Pure: nothing here touches React.

import type { AssistedRequest, Status } from '../../types'
import { STATUS } from '../../lib/format'
import { caseNote, DESK_STAGE, deskStage, type DeskStage } from '../kiosk/desk'
import { fits, type Filter } from './caseList'
import { outcomeShort, TONE } from './caseWords'

/** The customer as a list shows them: first name and last initial ("Kehinde O."), or nothing yet.
 *  "(synthetic)" and other brackets are left out. */
export function shortName(r: AssistedRequest): string {
  const words = (r.values.customerName?.value ?? '').replace(/\([^)]*\)/g, ' ').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return ''
  if (words.length === 1) return words[0]
  const last = words[words.length - 1]
  return `${words[0]} ${last[0].toUpperCase()}.`
}

/** The letter in the customer's avatar, or nothing when there's no name yet. */
export const initial = (r: AssistedRequest) => shortName(r).charAt(0).toUpperCase()

/** A kiosk form the customer never confirmed, with no complaint yet: left at the kiosk. Hidden from
 *  the list unless "Draft" is chosen. */
export const leftAtKiosk = (r: AssistedRequest) =>
  r.channel === 'kiosk' && r.status === 'draft' && r.phase !== 'confirmed' && r.confirmedVersion === null && !r.values.complaintType?.value?.trim()

/** How a chip feels: waiting on a person, good news, in progress, with a person, a problem, or quiet. */
export type ChipTone = 'wait' | 'good' | 'info' | 'staff' | 'bad' | 'quiet'
export type Chip = { label: string; tone: ChipTone; title?: string }

const STATUS_TONE: Record<Status, ChipTone> = { draft: 'quiet', pending: 'info', submitted: 'good', rejected: 'bad', failed: 'bad', printed: 'wait' }
const DESK_TONE: Record<DeskStage, ChipTone> = { 'at-kiosk': 'info', 'waiting-id': 'wait', 'name-review': 'wait', 'not-verified': 'bad', ready: 'wait', approve: 'wait' }
const CASE_TONE = { good: 'good', wait: 'wait', protect: 'info', staff: 'staff' } as const

/** The one chip a request shows: where Assisa's case is when there is one, else its status. An ID
 *  still to check comes first: it's what the desk does next. */
export function chipOf(r: AssistedRequest): Chip {
  if (leftAtKiosk(r)) return { label: 'Left at the kiosk', tone: 'quiet', title: 'Never confirmed at the kiosk' }
  const stage = deskStage(r)
  const c = r.caseFile
  if (stage === 'waiting-id' && c?.state !== 'approval') return { label: DESK_STAGE[stage].label, tone: 'wait', title: caseNote(r) ?? DESK_STAGE[stage].hint }
  if (c) {
    const tone: ChipTone = c.state === 'approval' ? 'wait' : c.state === 'checking' ? 'info' : c.outcome ? CASE_TONE[TONE[c.outcome]] : 'staff'
    return { label: outcomeShort(c) ?? 'Assisa’s case', tone, title: caseNote(r) }
  }
  if (stage) return { label: DESK_STAGE[stage].label, tone: DESK_TONE[stage], title: DESK_STAGE[stage].hint }
  return { label: STATUS[r.status].label, tone: STATUS_TONE[r.status], title: STATUS[r.status].hint }
}

/** The requests list's views: four in sight, the statuses under "More". */
export type View = 'needs' | 'solved' | 'team' | 'all' | Status
export const MAIN_VIEWS: View[] = ['needs', 'solved', 'team', 'all']
export const MORE_VIEWS: Status[] = ['draft', 'pending', 'printed', 'failed', 'rejected', 'submitted']

export const viewLabel = (v: View) => (v === 'needs' ? 'Needs you' : v === 'solved' ? 'Solved' : v === 'team' ? 'With a team' : v === 'all' ? 'All' : STATUS[v].label)

/** "Needs you": a refund to approve, or an ID to check at the desk. */
export const needsYouNow = (r: AssistedRequest) => fits(r, 'approval') || fits(r, 'id-check')

/** Is this request in the view? Forms left at the kiosk only under "Draft". */
export function inView(r: AssistedRequest, v: View): boolean {
  if (v === 'needs') return needsYouNow(r)
  if (v === 'draft') return fits(r, 'draft')
  if (leftAtKiosk(r)) return false
  return fits(r, v)
}

/** The view a filter chosen elsewhere (the dashboard's tiles) opens on. */
export const viewOf = (f: Filter): View => (f === 'approval' || f === 'id-check' ? 'needs' : f)
/** The filter kept for coming back to the list. */
export const filterOf = (v: View): Filter => (v === 'needs' ? 'approval' : v)

/** Does the request match what was typed: the customer's name, the ticket, the bank reference or
 *  the draft ID. */
export function matches(r: AssistedRequest, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const hay = [r.values.customerName?.value, r.caseFile?.ticket, r.reference, r.id].filter(Boolean).join(' ').toLowerCase()
  return q.split(/\s+/).every((word) => hay.includes(word))
}

/** What the list shows: a search looks through everything; otherwise the view. Newest first. */
export function listed(requests: AssistedRequest[], v: View, query = ''): AssistedRequest[] {
  const shown = query.trim() ? requests.filter((r) => matches(r, query)) : requests.filter((r) => inView(r, v))
  return shown.sort((a, b) => b.createdAt - a.createdAt)
}
