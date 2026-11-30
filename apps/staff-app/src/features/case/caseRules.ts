// The few rules about a case that the server and the screens both need. Nothing else is imported
// here, so the server (server/cases.ts) can use them without the conversation engine.

import type { AssistedRequest, CaseFile } from '../../types.ts'

/** Who approves a refund in the guest demo (there is no staff member). */
export const DEMO_APPROVER = 'You, at the desk (demo)'

/** At the kiosk before the desk has checked the customer's ID: their screen shows nothing of the
 *  account, and no refund is paid until it is checked. */
export const unverifiedAtKiosk = (r: Pick<AssistedRequest, 'channel' | 'identity'>) => r.channel === 'kiosk' && r.identity.state !== 'verified'

/** How a hand-over to staff starts when it can't wait (a card someone else may be using). */
export const URGENT = 'Urgent: '

/** Handed to staff, and it can't wait in a queue. */
export const urgentForStaff = (c: Pick<CaseFile, 'state' | 'reason'> | undefined) => c?.state === 'staff' && !!c.reason?.startsWith(URGENT)

/** Does the customer need to show their ID at the desk before the bank goes on? Only when what comes
 *  next touches their money or their card, or needs them there: money to move back (a refund waiting
 *  for approval, or one already paid), a card blocked or still to block, or a transaction to find on
 *  their statement with them. Anything else is logged for the bank to look into, and they may go. */
export function needsDesk(c: Pick<CaseFile, 'state' | 'reason' | 'outcome' | 'action'> | undefined): boolean {
  if (!c || c.state === 'checking') return false
  if (c.state === 'approval' || urgentForStaff(c) || c.outcome === 'not-found') return true
  const kind = c.action?.kind
  return kind === 'refund' || kind === 'reverse-duplicate' || kind === 'block-card'
}
