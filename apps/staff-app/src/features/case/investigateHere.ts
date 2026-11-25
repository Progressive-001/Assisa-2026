// Where Assisa looks into a complaint by herself once the customer has confirmed it, and what the
// kiosk's last screen may then show. Pure: nothing here touches React.
//
// At a kiosk in a branch the customer is a real person with a real account. Only the bank's own
// systems can say anything about it, so with none connected nobody pretends to: the form goes to the
// staff as it is, with its own reference. The public demo ("Try the demo") keeps the pretend bank,
// on a screen that says it is a demo.

import type { AssistedRequest } from '../../types'
import { mayInvestigate } from './caseWords'

export type Where = {
  /** "Try the demo": no sign-in, made-up details, nothing saved. */
  guest: boolean
  /** A real bank's systems are connected (features/bank/connected.ts). */
  bankConnected: boolean
}

/** Does Assisa look into this confirmed complaint, on the screen it was filled in on? */
export function investigatesHere(r: AssistedRequest, where: Where): boolean {
  if (!mayInvestigate(r)) return false
  if (where.guest) return true
  if (r.channel === 'kiosk') return where.bankConnected
  return true
}

/** The kiosk's last screen: `case` (she looked into it, and the bank's complaints system gave a
 *  ticket) or `form` (the form is with the staff, under its own reference). A ticket is shown only
 *  where one can be real: with a bank connected, or in the demo. */
export function kioskEnding(r: Pick<AssistedRequest, 'caseFile'>, where: Where): 'case' | 'form' {
  return r.caseFile?.ticket && (where.guest || where.bankConnected) ? 'case' : 'form'
}
