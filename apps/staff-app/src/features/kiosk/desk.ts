// The staff side of the branch kiosk: a form the customer filled on their own comes to the desk,
// where the staff member checks their ID with the bank's own check, then prints the form for them to
// sign. Pure: nothing here touches React.

import type { AssistedRequest, IdentityState } from '../../types'
import { addAudit } from '../request/requestOps'
import { naira } from '../resolve/investigate'

/** While the dashboard or the requests list is open, saved requests are read again this often, so
 *  a form finished at the kiosk shows up by itself. */
export const REFRESH_MS = 20_000

/** Where a kiosk form is on its way to the desk. */
export type DeskStage =
  /** The customer is still filling it in at the kiosk. */
  | 'at-kiosk'
  /** Confirmed by the customer; their ID isn't checked yet. */
  | 'waiting-id'
  /** The name on the bank's record differs from the form's: the staff member reviews it with them. */
  | 'name-review'
  /** The bank's check didn't verify them, or couldn't be done. */
  | 'not-verified'
  /** ID checked: ready to print for the customer to sign. */
  | 'ready'
  /** ID checked, and Assisa prepared a refund: the staff member approves it (or handles it). */
  | 'approve'

/** A complaint Assisa looked into at the kiosk: logged already (its ticket is the bank's acknowledgement). */
const logged = (r: AssistedRequest) => !!r.caseFile && r.status === 'submitted'

/** A kiosk form not yet printed or sent: where it is. Anything else: undefined (its own status says).
 *  A complaint Assisa looked into is logged as soon as the customer confirms it, but stays at the desk
 *  until the ID is checked and any refund she prepared is approved. */
export function deskStage(r: AssistedRequest): DeskStage | undefined {
  if (r.channel !== 'kiosk' || (r.status !== 'draft' && !logged(r))) return undefined
  if (r.phase !== 'confirmed') return r.phase === 'closed' ? undefined : 'at-kiosk'
  const state = r.identity.state
  if (state === 'verified') return !logged(r) ? 'ready' : r.caseFile?.state === 'approval' ? 'approve' : undefined
  return state === 'not-checked' ? 'waiting-id' : state === 'needs-review' ? 'name-review' : 'not-verified'
}

/** What Assisa did with a kiosk complaint, for the desk's queue and the form's page ("Refund ready to
 *  approve after ID check"). Nothing for a form she didn't look into. */
export function caseNote(r: AssistedRequest): string | undefined {
  const c = r.caseFile
  if (!c) return undefined
  const amount = c.action?.amount ?? c.txn?.amount
  const money = amount !== undefined ? `${naira(amount)} ` : ''
  const afterId = r.identity.state === 'verified' ? '' : ' after the ID check'
  if (c.state === 'checking') return 'Assisa is looking into it now'
  if (c.state === 'approval') return `Refund of ${money}ready to approve${afterId}`
  switch (c.outcome) {
    case 'refunded':
      return c.action?.approvedBy ? `Refunded ${money}· approved by ${c.action.approvedBy}` : `Assisa reversed the double charge of ${money.trim()}`
    case 'card-blocked':
      return 'Card blocked by Assisa; with the fraud team'
    case 'went-through':
      return 'The other bank received it: session ID ready for the customer'
    case 'already-back':
      return 'The money was already back: nothing to pay'
    case 'dispute-raised':
      return 'Dispute raised with the other bank'
    case 'not-found':
      return 'No matching transaction: go through the statement with them'
    default:
      return 'With you: Assisa took it as far as she could'
  }
}

/** Each stage in words (always with its colour, never colour alone). */
export const DESK_STAGE: Record<DeskStage, { label: string; hint: string }> = {
  'at-kiosk': { label: 'At the kiosk', hint: 'The customer is filling this in at the kiosk now.' },
  'waiting-id': { label: 'Waiting for ID check', hint: 'Filled in at the kiosk and confirmed by the customer. Check their ID, then print it.' },
  'name-review': { label: 'Name to review', hint: 'The name on the bank’s record differs. Review it with the customer before printing.' },
  'not-verified': { label: 'ID not verified', hint: 'The bank’s check didn’t verify the customer. Help them the bank’s usual way.' },
  ready: { label: 'Ready to print', hint: 'ID checked. Print the form for the customer to sign.' },
  approve: { label: 'Refund to approve', hint: 'ID checked. Assisa prepared a refund: approve it, or handle it yourself.' },
}

/** The bank's identity check results the staff member can record (the demo's mock check). */
export const ID_CHECKS: { state: IdentityState; label: string }[] = [
  { state: 'verified', label: 'Verified' },
  { state: 'not-verified', label: 'Not verified' },
  { state: 'unavailable', label: 'Check unavailable' },
]

/** Whose a form in the queue is: the signed-in staff member's, anyone's, or another staff member's. */
export type QueueGroup = 'mine' | 'anyone' | 'others'
export type QueueRow = { request: AssistedRequest; group: QueueGroup; since: number }

const ORDER: QueueGroup[] = ['mine', 'anyone', 'others']

/** When the customer confirmed it (they have been waiting since), or when it was started. */
export function waitingSince(r: AssistedRequest): number {
  return [...r.audit].reverse().find((a) => a.action === 'Confirmed the read-back')?.at ?? r.createdAt
}

/** "Waiting for ID check": kiosk forms confirmed but not yet ID-checked. Those for `me` first ("For
 *  you"), then "Anyone available", then other staff's; in each, whoever has waited longest first. */
export function idQueue(requests: AssistedRequest[], me: { name: string } | null): QueueRow[] {
  return requests
    .filter((r) => !r.example && deskStage(r) === 'waiting-id')
    .map((request): QueueRow => ({
      request,
      group: !request.assignedTo ? 'anyone' : request.assignedTo === me?.name ? 'mine' : 'others',
      since: waitingSince(request),
    }))
    .sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group) || a.since - b.since)
}

/** The customer's first name only ("Ada"), or nothing yet. */
export function firstName(r: AssistedRequest): string {
  return r.values.customerName?.value?.trim().split(/\s+/)[0] ?? ''
}

/** "Take this one": a form for "Anyone available" becomes this staff member's, in its history. */
export function takeOver(r: AssistedRequest, name: string): AssistedRequest {
  if (r.channel !== 'kiosk' || r.assignedTo || !name) return r
  return addAudit({ ...r, assignedTo: name }, name, 'Took this one', 'From “Anyone available” at the kiosk')
}
