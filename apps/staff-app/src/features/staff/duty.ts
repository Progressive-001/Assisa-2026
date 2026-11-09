// "On duty / On a break": whether the branch kiosk offers this staff member to its customers
// (server/staffDuty.ts). Kept on the server per staff member per day.

import type { Staff } from '../../types'
import { guestHeaders } from '../guest/guest'

/** The headers that say who is asking: the session cookie goes by itself; the demo sign-in sends its id. */
export const staffHeaders = (staff: Staff): Record<string, string> => ({ ...guestHeaders(), 'X-Assisa-Staff-Id': staff.id })

/** Set the switch (`on`), or without it say "I'm here" (on duty unless switched off today). The
 *  switch as the server now has it, or undefined if it couldn't be reached. */
export async function sendDuty(staff: Staff, on?: boolean): Promise<boolean | undefined> {
  try {
    const res = await fetch('/api/staff/duty', {
      method: 'POST',
      headers: { ...staffHeaders(staff), 'Content-Type': 'application/json' },
      body: JSON.stringify(on === undefined ? {} : { on }),
      cache: 'no-store',
    })
    if (!res.ok) return undefined
    const data = (await res.json()) as { on?: unknown }
    return typeof data.on === 'boolean' ? data.on : undefined
  } catch {
    return undefined
  }
}
