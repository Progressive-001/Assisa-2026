// What a visitor has spent of their demos, remembered between page loads.
//
// One demo is one form started: the count goes up at the customer's first answer written to the form
// (the form screen's `onFormStarted`, in KioskDemo), never when the form is only opened, never again as
// they go on or finish, and not for a form that failed to open or was left before any answer. "New Form"
// after a finished form is a new form: one more, at its first answer. A visitor is not cut off mid-form:
// the allowance is looked at only on the welcome, before a form is opened, where "spent" shows when
// nothing is left.
//
// The spend is kept here, in the browser, past the page it was spent in. It is not a security measure
// (the server's guest caps are: server/guestLimits.ts, 40 understanding calls an hour per visitor); it
// is the honest number under the pill, and it survives the reload that a visitor actually does, such as
// looking at their bank app and then coming back.
//
// A spent demo is put back after `RESET_HOURS`, so a visitor who tries it today can try it again
// tomorrow rather than being locked out for ever.

import { isOwner, watchOwner } from './owner'

/** When a visitor's spent demos are put back: the same hourly rhythm the server's guest caps use. */
export const RESET_HOURS = 1

/** How many demos a visitor gets: each is one form started. */
export const DEMOS_ALLOWED = 2

// (A new key: the old count was in chat messages, which no longer exist on the form screen.)
const KEY = 'assisa.demo.spent.v2'

/** What is remembered: how many demos (forms started) were spent, and when the last was (to time the reset). */
export type Spent = { demos: number; at: number }

const empty: Spent = { demos: 0, at: 0 }

/** The number in this page, which is the one that matters while the page is open. Storage is the copy
 *  that outlives it: storage can be blocked (a browser set to refuse it, a private window), and a demo
 *  that cannot remember across reloads is still a working demo for this visit. */
let memo: Spent | undefined

function read(): Spent {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return empty
    const got = JSON.parse(raw) as Partial<Spent>
    return {
      demos: Number.isFinite(got.demos) ? Math.min(DEMOS_ALLOWED, Math.max(0, Math.floor(Number(got.demos)))) : 0,
      at: Number.isFinite(got.at) ? Number(got.at) : 0,
    }
  } catch {
    return empty
  }
}

function write(spent: Spent) {
  memo = spent
  try {
    localStorage.setItem(KEY, JSON.stringify(spent))
  } catch {
    // storage blocked: `memo` above still holds it for this visit
  }
}

const listeners = new Set<() => void>()

/** What the visitor has spent, as of `now`: nothing once the reset has passed, and never anything for the
 *  owner (owner.ts; the server's own limits still apply). */
export function spentDemos(now = Date.now()): Spent {
  if (isOwner()) return empty
  const spent = memo ?? read()
  memo = spent
  if (!spent.at) return empty
  if (now - spent.at >= RESET_HOURS * 60 * 60 * 1000) {
    write(empty)
    return empty
  }
  return spent
}

/** A form was started (its first answer was written): the visitor has spent one demo. Never more than they have,
 *  and the hour starts again from this one. */
export function noteDemoStarted(now = Date.now()) {
  const spent = spentDemos(now)
  write({ demos: Math.min(DEMOS_ALLOWED, spent.demos + 1), at: now })
  for (const l of listeners) l()
}

/** How many demos are left, of `DEMOS_ALLOWED`. */
export const demosLeft = (spent: Spent): number => Math.max(0, DEMOS_ALLOWED - spent.demos)

/** The visitor asked to start again: their progress is gone, but the demos they already spent are
 *  not given back. (Starting over is not a second allowance.) Nor is the hour until they come back
 *  started again: the time the screen gives for that (`demosBackAt`) stays true after a fresh start. */
export function keepSpent(now = Date.now()) {
  // Only read: a reset that is due happens here, and nothing else changes.
  spentDemos(now)
}

/** When the spent demos are put back: `RESET_HOURS` after the last demo was started. 0 when nothing is spent. */
export const demosBackAt = (spent: Spent): number => (spent.demos && spent.at ? spent.at + RESET_HOURS * 60 * 60 * 1000 : 0)

/** Watching it, so the pill redraws when another tab spends something too. */
export function watchSpent(listener: () => void): () => void {
  listeners.add(listener)
  const stopOwner = watchOwner(listener)
  const onStorage = (e: StorageEvent) => {
    // Another tab changed it: this page's copy is out of date, so it is read again from storage.
    if (e.key === KEY || e.key === null) {
      memo = undefined
      listener()
    }
  }
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    stopOwner()
    if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage)
  }
}

/** For tests: a visitor who has spent nothing. */
export function forgetSpent() {
  memo = empty
  try {
    localStorage.removeItem(KEY)
  } catch {
    // nothing to forget
  }
  for (const l of listeners) l()
}
