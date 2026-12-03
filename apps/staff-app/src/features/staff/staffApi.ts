// The browser's side of staff sign-in (server/staffAuth.ts). The session itself is an httpOnly
// cookie: this code never sees it, and every same-site request carries it on its own.

import type { Staff } from '../../types'
import { roleLabel, type StaffRole } from './access'
import { isKioskPath } from '../kiosk/kiosk'
import { noteApprovalLimit } from '../case/useManagerAbove'

type Account = { email: string; name: string; branch: string; role: StaffRole }

/** How this server signs staff in. */
export type SignInMode =
  /** Staff accounts: email and password. `staff` when a session is already open. */
  | { mode: 'accounts'; ready: boolean; staff?: Staff }
  /** No staff accounts set up (a laptop, the demo deployment): the demo sign-in. */
  | { mode: 'demo' }
  /** The server couldn't be reached. */
  | { mode: 'offline' }
  /** The server is there but can't check the sign-in right now (503). NOT "signed out": keep what is
   *  on screen and ask again after a pause. */
  | { mode: 'unavailable' }

/** How long to wait before asking again after "can't check right now": 5 s, doubling, up to a minute. */
export const reconnectDelay = (attempt: number) => Math.min(60_000, 5_000 * 2 ** Math.max(0, attempt))

// The loading screen once kept a hint here that a staff session was open (to draw the console's frame
// while it loaded). It has no frame now: the hint is no longer written, and an old one is cleared.
try {
  localStorage.removeItem('assisa.signedIn')
} catch {
  // Private window or blocked storage: nothing to clear.
}

export const staffFromAccount = (a: Account): Staff => ({ id: a.email, email: a.email, name: a.name, branch: a.branch, access: a.role, role: roleLabel(a.role) })

type MeAnswer = { mode?: string; ready?: boolean; signedIn?: boolean; staff?: Account; approvalLimit?: number; kiosk?: boolean }

/** A sign-out on its way to the server: asking who is signed in waits for it. */
let ending: Promise<void> = Promise.resolve()

/** Who is signed in. Also counts as activity: the server's idle clock starts again. */
export async function fetchMe(): Promise<SignInMode> {
  await ending
  try {
    const res = await fetch('/api/staff/me', { cache: 'no-store' })
    if (res.status === 503) return { mode: 'unavailable' }
    const data = (await res.json().catch(() => ({}))) as MeAnswer
    // The most a staff member may approve here (the screens say "needs a manager" above it).
    if (data.mode === 'demo' || data.mode === 'accounts') noteApprovalLimit(data.approvalLimit)
    if (data.mode === 'demo') {
      return { mode: 'demo' }
    }
    if (data.mode !== 'accounts') return { mode: 'offline' }
    // The kiosk's tablet has its own limited session (server/staffAuth.ts): a console's session doesn't
    // start the kiosk, and the kiosk's doesn't open the console. Each asks for the password instead.
    const fits = !!data.kiosk === isKioskPath()
    const staff = data.signedIn && data.staff && fits ? staffFromAccount(data.staff) : undefined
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
      // On the kiosk's tablet, signing in doesn't put this staff member on duty (server/staffDuty.ts),
      // and the session it gets can only work on the form the kiosk is filling in.
      body: JSON.stringify({ email, password, ...(isKioskPath() ? { kiosk: true } : {}) }),
    })
    const data = (await res.json().catch(() => ({}))) as { staff?: Account; error?: string }
    if (res.ok && data.staff) {
      return { ok: true, staff: staffFromAccount(data.staff) }
    }
    return { ok: false, error: data.error ?? 'Sign-in didn’t work this time. Please try again.' }
  } catch {
    return { ok: false, error: 'Can’t reach Assisa right now. Check the connection, then try again.' }
  }
}

/** Ends the session on the server (and clears its cookie). Never throws. Gives back what the server
 *  said when it could not end the session everywhere (to show), otherwise nothing. */
export function signOutOnServer(): Promise<string | undefined> {
  const done = fetch('/api/staff/sign-out', { method: 'POST', keepalive: true }).then(
    async (res) => {
      const data = (await res.json().catch(() => ({}))) as { everywhere?: boolean; message?: string }
      return data.everywhere === false && typeof data.message === 'string' ? data.message : undefined
    },
    () => undefined, // offline: the session still ends on its own after the idle timeout
  )
  ending = done.then(() => undefined)
  return done
}
