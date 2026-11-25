// Has the customer's confirmed form reached the server? The kiosk tells them "the staff now have
// your form", and shows its reference, only when it has. Until then it waits; and when it can't be
// sent (the tablet is offline, the server refused it, or it is taking far too long) it says so, with
// a way on. Pure: nothing here touches React.

import type { SaveStatus } from '../../app/store'

export type Sent =
  /** On its way: a calm wait. */
  | 'sending'
  /** The server has it, in the version the customer confirmed. */
  | 'sent'
  /** It could not be sent: say so, keep the answers, offer "Try again" and a staff member. */
  | 'not-sent'

/** Waiting longer than this for the server is not a calm wait any more. */
export const SEND_PATIENCE_MS = 12_000

/** `waitedMs`: how long the kiosk has been waiting for this form to be taken. */
export function sentState(id: string, saving: Pick<SaveStatus, 'state' | 'confirmedIds'>, waitedMs = 0): Sent {
  // The server's own word, and the only thing that counts: an earlier "saved" was for an earlier
  // version of the form, before the customer said yes.
  if (saving.confirmedIds.has(id)) return 'sent'
  if (saving.state === 'waiting' || saving.state === 'refused' || saving.state === 'off') return 'not-sent'
  return waitedMs >= SEND_PATIENCE_MS ? 'not-sent' : 'sending'
}
