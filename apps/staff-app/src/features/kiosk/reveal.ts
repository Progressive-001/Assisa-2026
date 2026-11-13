// Private details on the kiosk's screen. A banking hall is a public place, so a phone number, an
// account number, an email and a home address are masked wherever the customer's screen shows them,
// by one rule: the read-back's own (`present` in assistant/answers.ts, set by each detail's `shown`
// setting). The customer can ask to see them ("Show my details" on the read-back card); they hide
// again by themselves after a short time, on a second tap, and when the customer leaves.
// Nothing here changes a value, what Assisa says aloud, what staff see, or what is printed.

import { parseAnswer, present } from '../assistant/answers'
import { display } from '../request/fields'
import type { AssistedRequest, FieldDef, FieldValue, Workflow } from '../../types'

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

// ── The customer's own words in the conversation ─────────────────────────────

/** A private detail and the value to hide wherever the customer wrote it. */
export type PrivateDetail = { def: FieldDef; value: string }

/** The private details on this request: the ones on the form now, and the one the customer has just
 *  answered while Assisa is still reading it (her question names the detail). */
export function privateDetails(request: Pick<AssistedRequest, 'values' | 'pending' | 'asking' | 'phase'>, form: Workflow): PrivateDetail[] {
  const found: PrivateDetail[] = form.fields.filter((def) => isHidden(def, request.values[def.key])).map((def) => ({ def, value: request.values[def.key].value }))
  const asked = request.pending && request.phase === 'ask' && request.asking ? form.fields.find((f) => f.key === request.asking!.key) : undefined
  const answer = asked?.shown === 'masked' ? parseAnswer(asked, request.pending!) : undefined
  if (asked && answer && isHidden(asked, { value: answer, source: 'customer', at: 0 })) found.push({ def: asked, value: answer })
  return found
}

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Where a value is written in a sentence, however it was typed: a number with or without spaces or
 *  dashes between its digits (a phone number also with +234 for its first 0); an email or an address
 *  in any capitals and spacing. */
function written({ def, value }: PrivateDetail): RegExp | undefined {
  if (def.kind === 'account' || def.kind === 'phone') {
    const digits = value.replace(/\D/g, '')
    if (digits.length < 7) return undefined
    const run = (d: string) => [...d].join('[\\s-]?')
    const body = def.kind === 'phone' && digits.startsWith('0') ? `(?:\\+?234[\\s-]?|0[\\s-]?)${run(digits.slice(1))}` : run(digits)
    return new RegExp(`(?<![\\d+])${body}(?!\\d)`, 'g')
  }
  if (def.kind === 'email' || def.kind === 'address') {
    const words = value.trim().split(/\s+/).map(escaped).join('\\s+')
    return words ? new RegExp(words, 'gi') : undefined
  }
  return undefined
}

/** The customer's own words as the kiosk's screen shows them: each private detail they wrote is
 *  masked the same way as on the read-back card. Only a value that is on the form (or being read
 *  now) is hidden, exactly where it is written; nothing else in the message is touched. */
export function saidOnScreen(text: string, details: PrivateDetail[], revealed: boolean): string {
  if (revealed) return text
  return details.reduce((shown, detail) => {
    const where = written(detail)
    return where ? shown.replace(where, present(detail.def, detail.value).display) : shown
  }, text)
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
