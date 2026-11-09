// The staff side of the branch kiosk: a form the customer filled on their own comes to the desk,
// where the staff member checks their ID with the bank's own check, then prints the form for them to
// sign. Pure: nothing here touches React.

import type { AssistedRequest, IdentityState } from '../../types'
import { addAudit } from '../request/requestOps'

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

/** A kiosk form not yet printed or sent: where it is. Anything else: undefined (its own status says). */
export function deskStage(r: AssistedRequest): DeskStage | undefined {
  if (r.channel !== 'kiosk' || r.status !== 'draft') return undefined
  if (r.phase !== 'confirmed') return r.phase === 'closed' ? undefined : 'at-kiosk'
  const state = r.identity.state
  return state === 'not-checked' ? 'waiting-id' : state === 'needs-review' ? 'name-review' : state === 'verified' ? 'ready' : 'not-verified'
}

/** Each stage in words (always with its colour, never colour alone). */
export const DESK_STAGE: Record<DeskStage, { label: string; hint: string }> = {
  'at-kiosk': { label: 'At the kiosk', hint: 'The customer is filling this in at the kiosk now.' },
  'waiting-id': { label: 'Waiting for ID check', hint: 'Filled in at the kiosk and confirmed by the customer. Check their ID, then print it.' },
  'name-review': { label: 'Name to review', hint: 'The name on the bank’s record differs. Review it with the customer before printing.' },
  'not-verified': { label: 'ID not verified', hint: 'The bank’s check didn’t verify the customer. Help them the bank’s usual way.' },
  ready: { label: 'Ready to print', hint: 'ID checked. Print the form for the customer to sign.' },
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
