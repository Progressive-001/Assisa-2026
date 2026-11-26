// What a visitor has spent of their demos, remembered between page loads.
//
// The allowance used to live only in the conversation in memory: `demoLimits` counted the customer's
// messages in `request.chat`, so leaving the page — or a reload — started a fresh conversation with
// nothing sent, and the pill said "2 free demos" again. A limit that a reload resets is not a limit,
// and a pill that says two when the real number is "as many as you like" is worse than no pill: it
// is a promise the app does not keep.
//
// So the spend is kept here, in the browser, past the conversation it was spent in. It is not a
// security measure (the server's guest caps are: server/guestLimits.ts, 40 understanding calls an
// hour per visitor); it is the honest number under the pill, and it survives the reload that a
// visitor actually does — looking at their bank app, then coming back.
//
// A spent demo is put back after `RESET_HOURS`, so a visitor who tries it today can try it again
// tomorrow rather than being locked out for ever.

/** When a visitor's spent demos are put back: the same hourly rhythm the server's guest caps use. */
export const RESET_HOURS = 1

const KEY = 'assisa.demo.spent'

/** What is remembered: how many answers were spent, and when they were last spent (to time the reset). */
export type Spent = { messages: number; at: number }

const empty: Spent = { messages: 0, at: 0 }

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
      messages: Number.isFinite(got.messages) ? Math.max(0, Number(got.messages)) : 0,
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

/** What the visitor has spent, as of `now`: nothing once the reset has passed. */
export function spentDemos(now = Date.now()): Spent {
  const spent = memo ?? read()
  memo = spent
  if (!spent.at) return empty
  if (now - spent.at >= RESET_HOURS * 60 * 60 * 1000) {
    write(empty)
    return empty
  }
  return spent
}

/** Note that the visitor has spent `messages` answers in this visit. It only ever goes up while the
 *  reset window is open: a second tab, or a reload, cannot hand demos back. */
export function noteSpent(messages: number, now = Date.now()) {
  const spent = spentDemos(now)
  const next = { messages: Math.max(spent.messages, messages), at: now }
  write(next)
  for (const l of listeners) l()
}

/** The visitor asked to start again: their progress is gone, but the demos they already spent are
 *  not given back. (Starting over is not a second allowance.) Nor is the hour until they come back
 *  started again: the time the screen gives for that (`demosBackAt`) stays true after a fresh start. */
export function keepSpent(now = Date.now()) {
  // Only read: a reset that is due happens here, and nothing else changes.
  spentDemos(now)
}

/** When the spent demos are put back: `RESET_HOURS` after the last answer. 0 when nothing is spent. */
export const demosBackAt = (spent: Spent): number => (spent.messages && spent.at ? spent.at + RESET_HOURS * 60 * 60 * 1000 : 0)

/**
 * What was spent outside the conversation on screen: what earlier visits spent (`before`, read when
 * this conversation began), or more if another tab has spent since. Never this conversation's own
 * answers: what is remembered (`remembered`) includes them as soon as they are noted, and the pill
 * counts them from the conversation itself (`sentHere`). They used to be counted from both, so every
 * answer cost two and "2 free demos" ended after about one.
 */
export const spentElsewhere = (before: number, remembered: number, sentHere: number): number => Math.max(0, before, remembered - sentHere)

/** Watching it, so the pill redraws when another tab spends something too. */
export function watchSpent(listener: () => void): () => void {
  listeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) listener()
  }
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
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
