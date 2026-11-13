// Private details on the kiosk's screen. A banking hall is a public place, so a phone number, an
// account number, an email and a home address are masked wherever the customer's screen shows them,
// by one rule: the read-back's own (`present` in assistant/answers.ts, set by each detail's `shown`
// setting). The customer can ask to see them ("Show my details" on the read-back card); they hide
// again by themselves after a short time, on a second tap, and when the customer leaves.
// Nothing here changes a value, what Assisa says aloud, what staff see, or what is printed.

import { present } from '../assistant/answers'
import { display } from '../request/fields'
import type { FieldDef, FieldValue } from '../../types'

/** How long the details stay in full once the customer asks to see them, in seconds. */
export const REVEAL_S = 20

/** A detail a public screen hides (there is a value, and its masked form differs from it). */
export function isHidden(def: FieldDef, v?: FieldValue): boolean {
  return !!v?.value && !v.skipped && def.shown === 'masked' && present(def, v.value).display !== display(def, v)
}

/** A detail as the kiosk's screen shows it: masked by the read-back's rule, or in full once the
 *  customer has asked to see it. */
export function onScreen(def: FieldDef, v: FieldValue | undefined, revealed: boolean): string {
  return !revealed && isHidden(def, v) ? present(def, v!.value).display : display(def, v)
}

// ── "Show my details": asked for, and for how long ───────────────────────────

/** The conversation whose details are shown in full, and until when (ms since epoch). */
type Shown = { id: string; until: number }

let shown: Shown | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const watchers = new Set<() => void>()

/** Hide them again (a second tap, time up, the customer confirmed, walked away or was wiped). */
export function hideDetails() {
  if (timer !== undefined) clearTimeout(timer)
  timer = undefined
  if (!shown) return
  shown = null
  watchers.forEach((tell) => tell())
}

/** The customer asked to see their details: in full for a short time, for this conversation only. */
export function showDetails(id: string, now = Date.now()) {
  if (timer !== undefined) clearTimeout(timer)
  shown = { id, until: now + REVEAL_S * 1000 }
  timer = setTimeout(hideDetails, REVEAL_S * 1000)
  watchers.forEach((tell) => tell())
}

/** One control: a tap shows them, a second tap hides them. */
export function toggleDetails(id: string, now = Date.now()) {
  if (revealedUntil(id, now) === undefined) showDetails(id, now)
  else hideDetails()
}

/** Until when this conversation's details are shown in full; nothing while they are hidden (never
 *  asked for, asked for another conversation, or the time is up). */
export function revealedUntil(id: string | undefined, now = Date.now()): number | undefined {
  return id && shown?.id === id && now < shown.until ? shown.until : undefined
}

/** Whole seconds left before they hide again, for the control's small countdown. */
export function secondsLeft(until: number, now = Date.now()): number {
  return Math.min(REVEAL_S, Math.max(0, Math.ceil((until - now) / 1000)))
}

/** Told whenever the details are shown or hidden (for the screen to follow). */
export function watchReveal(tell: () => void): () => void {
  watchers.add(tell)
  return () => {
    watchers.delete(tell)
  }
}
