// The browser's side of staff sign-in (server/staffAuth.ts). The session itself is an httpOnly
// cookie: this code never sees it, and every same-site request carries it on its own.

import type { Staff } from '../../types'
import { roleLabel, type StaffRole } from './access'
import { isKioskPath } from '../kiosk/kiosk'

type Account = { email: string; name: string; branch: string; role: StaffRole }

/** How this server signs staff in. */
export type SignInMode =
  /** Staff accounts: email and password. `staff` when a session is already open. */
  | { mode: 'accounts'; ready: boolean; staff?: Staff }
  /** No staff accounts set up (a laptop, the demo deployment): the demo sign-in. */
  | { mode: 'demo' }
  /** The server couldn't be reached. */
  | { mode: 'offline' }

/** A hint for the first-load placeholder in index.html: a staff session is open, so the console (not the
 *  sign-in card) is about to show. Only "1" or nothing: never who it is. The session itself stays in its
 *  httpOnly cookie. */
const SIGNED_IN_HINT = 'assisa.signedIn'
function hintSignedIn(on: boolean) {
  try {
    if (on) localStorage.setItem(SIGNED_IN_HINT, '1')
    else localStorage.removeItem(SIGNED_IN_HINT)
  } catch {
    // Private window or blocked storage: the placeholder just shows the sign-in card's shape.
  }
}

export const staffFromAccount = (a: Account): Staff => ({ id: a.email, email: a.email, name: a.name, branch: a.branch, access: a.role, role: roleLabel(a.role) })

type MeAnswer = { mode?: string; ready?: boolean; signedIn?: boolean; staff?: Account }

/** A sign-out on its way to the server: asking who is signed in waits for it. */
let ending: Promise<void> = Promise.resolve()

/** Who is signed in. Also counts as activity: the server's idle clock starts again. */
export async function fetchMe(): Promise<SignInMode> {
  await ending
  try {
    const res = await fetch('/api/staff/me', { cache: 'no-store' })
    const data = (await res.json().catch(() => ({}))) as MeAnswer
    if (data.mode === 'demo') {
      hintSignedIn(false)
      return { mode: 'demo' }
    }
    if (data.mode !== 'accounts') return { mode: 'offline' }
    const staff = data.signedIn && data.staff ? staffFromAccount(data.staff) : undefined
    hintSignedIn(!!staff)
    return { mode: 'accounts', ready: !!data.ready, staff }
  } catch {
    return { mode: 'offline' }
  }
}

export type SignInResult = { ok: true; staff: Staff } | { ok: false; error: string }

export async function signInWithPassword(email: string, password: string): Promise<SignInResult> {
  try {
    const res = await fetch('/api/staff/sign-in', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // On the kiosk's tablet, signing in doesn't put this staff member on duty (server/staffDuty.ts).
      body: JSON.stringify({ email, password, ...(isKioskPath() ? { kiosk: true } : {}) }),
    })
    const data = (await res.json().catch(() => ({}))) as { staff?: Account; error?: string }
    if (res.ok && data.staff) {
      hintSignedIn(true)
      return { ok: true, staff: staffFromAccount(data.staff) }
    }
    return { ok: false, error: data.error ?? 'Sign-in didn’t work this time. Please try again.' }
  } catch {
    return { ok: false, error: 'Can’t reach Assisa right now. Check the connection, then try again.' }
  }
}

/** Ends the session on the server (and clears its cookie). Never throws. */
export function signOutOnServer(): Promise<void> {
  hintSignedIn(false)
  ending = fetch('/api/staff/sign-out', { method: 'POST', keepalive: true }).then(
    () => undefined,
    () => undefined, // offline: the session still ends on its own after the idle timeout
  )
  return ending
}
