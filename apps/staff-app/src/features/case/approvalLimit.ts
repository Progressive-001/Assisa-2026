// Who may approve a refund, and up to how much. A staff member approves what Assisa prepared up to
// the bank's limit; above it, only a manager can. Shared by the screens (which say "needs a manager"
// instead of offering a button that would be refused) and the server (which is the one that decides:
// server/cases.ts). The bank sets the amount (APPROVAL_LIMIT_STAFF); handing a case over to handle
// it yourself ("I'll handle it") pays nothing, so anyone may do that.

import type { StaffRole } from '../staff/access.ts'

/** Until the bank sets its own: a staff member approves up to this many naira. A manager: any amount. */
export const STAFF_APPROVAL_LIMIT = 100_000

/**
 * The bank's limit from the APPROVAL_LIMIT_STAFF setting, in naira: "100000", "100,000" or
 * "₦100,000". 0 means every refund needs a manager. Missing or not a whole amount: the default
 * (never "no limit" by mistake).
 */
export function approvalLimitFrom(value: string | undefined): number {
  const text = (value ?? '').replace(/[₦,\s]|naira|ngn/gi, '')
  if (!/^\d{1,12}$/.test(text)) return STAFF_APPROVAL_LIMIT
  return Number(text)
}

/** Must a manager approve this amount? (Someone whose role isn't known is not a manager.) */
export const needsManager = (role: StaffRole | undefined, amount: number, limit: number = STAFF_APPROVAL_LIMIT) => role !== 'manager' && amount > limit
