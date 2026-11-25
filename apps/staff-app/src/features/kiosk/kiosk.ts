// The branch kiosk: a tablet on the wall of the banking hall, where a customer fills a form with
// Assisa on their own, with no staff member beside them. It lives at …/kiosk. A staff member signs in
// on the tablet and starts it; from then on it shows only the kiosk, and nothing a customer enters
// stays on it after they finish (or walk away).

import type { Staff } from '../../types'
import { staffHeaders } from '../staff/duty'

/** The kiosk lives at …/kiosk. …/kiosk/a and …/kiosk/b open the same kiosk: they were the addresses of
 *  the two designs once tried side by side, and a tablet may still have one bookmarked. */
export const isKioskPath = (path = typeof window === 'undefined' ? '' : window.location.pathname) => /\/kiosk(\/[ab])?\/?$/i.test(path)

/** A started kiosk is remembered on the tablet, so a reload goes straight back to the welcome. */
const STARTED_KEY = 'assisa-kiosk-started'
export const kioskStarted = {
  get(): boolean {
    try {
      return window.localStorage.getItem(STARTED_KEY) === '1'
    } catch {
      return false
    }
  },
  set(on: boolean) {
    try {
      if (on) window.localStorage.setItem(STARTED_KEY, '1')
      else window.localStorage.removeItem(STARTED_KEY)
    } catch {
      // No storage here: the kiosk just asks to be started again after a reload.
    }
  },
}

/** On the welcome, quietly: the languages still to come. */
export const LANGUAGES_SOON = ['Yorùbá', 'Igbo', 'Hausa']

let kiosk = false
/** This tablet is running as the kiosk (staff-only tools are hidden). */
export const isKiosk = () => kiosk
export const setKiosk = (on: boolean) => {
  kiosk = on
}

let selfPlaying = false
/**
 * The kiosk's demo, playing itself on the website: there is nobody at the screen. It answers with the
 * demo's own words, so no microphone is ever opened (a browser would ask the visitor for permission
 * the moment one was), and the screen never asks anyone to tap or talk.
 *
 * Different from `isKiosk`: a kiosk in a bank has a person standing at it, and does listen.
 */
export const isSelfPlaying = () => selfPlaying
export const setSelfPlaying = (on: boolean) => {
  selfPlaying = on
}

/** Nobody has touched the screen, typed or spoken for this long, and Assisa is not speaking: the
 *  form is hidden at once and "Are you still there?" asked (features/kiosk/stillThere.ts). */
export const STILL_THERE_MS = 60_000
/** With the read-back open they are reading and checking every detail, which is slow and quiet: it
 *  waits this long instead. Not for ever: a read-back nobody is at is still somebody's details. */
export const READING_MS = 3 * 60_000
/** Assisa's voice, or the customer's, counts as someone being there for at most this long at a
 *  stretch: a voice that never stops is a fault, and must not keep a form on show. */
export const VOICE_CAP_MS = 2 * 60_000
/** Gone to fetch a staff member ("Get a staff member"): the form is hidden already, and waits this
 *  long for them to come back before the kiosk asks whether anyone is still there. */
export const HELP_WAIT_MS = 5 * 60_000
/** Then, with no answer, everything is wiped after this many seconds. Half a minute: time to look
 *  up from a bag or a phone and tap "I'm still here" (it was 10, which is no time at all). The form
 *  is hidden for all of it, so the wait shows nobody anything. */
export const WIPE_AFTER_S = 30
/** The reference stays on the last screen until the customer taps "Done". Left alone for this long
 *  (nobody touches the screen), the kiosk starts counting down to clear itself for the next customer. */
export const FINISH_STAYS_S = 90
/** That countdown, in seconds; any touch stops it (features/kiosk/finishClock.ts). */
export const FINISH_CLEAR_S = 15
/** While the kiosk runs, it keeps the staff session that started it alive (the server ends any
 *  session after a working day all the same). */
export const KEEP_ALIVE_MS = 4 * 60_000

/** A staff member the customer can choose ("Who is attending to you today?"). */
export type KioskStaff = { name: string }

/** The staff on duty now at the kiosk's branch (names only), from the server: those who signed in
 *  today and haven't switched to "On a break" (server/staffDuty.ts). Empty if nobody is, or they
 *  can't be read: the customer then sees "Anyone available" only. */
export async function branchStaff(session: Staff): Promise<KioskStaff[]> {
  try {
    const res = await fetch('/api/staff/branch', { headers: staffHeaders(session), cache: 'no-store' })
    if (!res.ok) return []
    const data = (await res.json()) as { staff?: unknown }
    return Array.isArray(data.staff) ? data.staff.filter((s): s is KioskStaff => !!s && typeof (s as KioskStaff).name === 'string') : []
  } catch {
    return []
  }
}
