// For the screens: is this refund above what the signed-in person may approve? The server decides
// (server/cases.ts); the screens ask so they can say "needs a manager" and offer the way forward
// (a link for a manager), instead of an Approve button that would only be refused.

import { useEffect, useSyncExternalStore } from 'react'
import { createStore } from '../voice/modelStatus'
import { isGuest } from '../guest/guest'
import { fetchMe } from '../staff/staffApi'
import type { Staff } from '../../types'
import { needsManager, STAFF_APPROVAL_LIMIT } from './approvalLimit'

/** The most a staff member may approve here, as the server last said (the default until it has). */
export const approvalLimit = createStore(STAFF_APPROVAL_LIMIT)

let asked = false
/** The server told us (with "who am I"): remember it, for every screen. */
export function noteApprovalLimit(limit: unknown) {
  asked = true
  if (typeof limit === 'number' && Number.isFinite(limit) && limit >= 0) approvalLimit.set(limit)
}

/** The staff limit in naira. Asks the server once, if nothing has asked "who am I" yet. */
export function useApprovalLimit(): number {
  // (The same value when a page is drawn on the server, or in a test.)
  const limit = useSyncExternalStore(approvalLimit.subscribe, approvalLimit.get, approvalLimit.get)
  useEffect(() => {
    if (asked || isGuest()) return
    asked = true
    void fetchMe()
  }, [])
  return limit
}

/**
 * The staff limit, when `staff` can't approve `amount` (a manager must); undefined when they can.
 * Never in "Try the demo": the visitor plays both sides there.
 */
export function useManagerAbove(staff: Pick<Staff, 'access'> | null, amount: number): number | undefined {
  const limit = useApprovalLimit()
  if (!staff || isGuest()) return undefined
  return needsManager(staff.access, amount, limit) ? limit : undefined
}
