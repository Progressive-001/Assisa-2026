// The branch kiosk: a tablet on the wall of the banking hall, where a customer fills a form with
// Assisa on their own, with no staff member beside them. It lives at …/kiosk. A staff member signs in
// on the tablet and starts it; from then on it shows only the kiosk, and nothing a customer enters
// stays on it after they finish (or walk away).

import { STAFF } from '../../data/workflow'
import type { Staff } from '../../types'

/** The kiosk lives at …/kiosk. */
export const isKioskPath = (path = typeof window === 'undefined' ? '' : window.location.pathname) => /\/kiosk\/?$/.test(path)

let kiosk = false
/** This tablet is running as the kiosk (staff-only tools are hidden). */
export const isKiosk = () => kiosk
export const setKiosk = (on: boolean) => {
  kiosk = on
}

/** Nobody has touched the screen, typed or spoken for this long: the form is hidden at once and
 *  "Are you still there?" asked. */
export const STILL_THERE_MS = 60_000
/** Then, with no answer, everything is wiped after this many seconds. */
export const WIPE_AFTER_S = 10
/** The reference shows for this long after the form is confirmed, then the kiosk clears itself. */
export const FINISH_CLEAR_S = 15
/** While the kiosk runs, it keeps the staff session that started it alive (the server ends any
 *  session after a working day all the same). */
export const KEEP_ALIVE_MS = 4 * 60_000

/** A staff member the customer can choose ("Who is attending to you today?"). */
export type KioskStaff = { name: string }

/** The staff at the kiosk's branch: from the server with staff accounts (names only), or the demo
 *  staff without. Empty if they can't be read: the customer then sees "Anyone available" only. */
export async function branchStaff(session: Staff): Promise<KioskStaff[]> {
  if (!session.email) return STAFF.filter((s) => s.branch === session.branch).map((s) => ({ name: s.name }))
  try {
    const res = await fetch('/api/staff/branch', { cache: 'no-store' })
    if (!res.ok) return []
    const data = (await res.json()) as { staff?: unknown }
    return Array.isArray(data.staff) ? data.staff.filter((s): s is KioskStaff => !!s && typeof (s as KioskStaff).name === 'string') : []
  } catch {
    return []
  }
}
