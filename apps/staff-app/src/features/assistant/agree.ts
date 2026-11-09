// Answers that must agree with each other. "ATM debited, no cash" is cash an ATM didn't pay out, so
// it can't also be a transfer made on the mobile app. When two answers don't fit, Assisa says plainly
// what doesn't fit and asks which one is right, instead of writing both down. Whatever the customer
// says then wins, and the other detail is put right (when only one answer fits) or asked again.
// Used by the engine (agent.ts).

import { field, isComplaint } from '../../data/forms'
import type { Workflow } from '../../types'
import { matchOption, norm, type Values, type ValueUpdate } from './answers'
import type { Lines } from '../language/lines'

/** When `key` is `value`, the detail `needs` can only be one of `fits`. */
type Rule = { key: string; value: string; needs: string; fits: string[] }

/** The complaint form's own rules: only what plainly can't be, so an ordinary answer is never
 *  questioned. (A transfer can be made almost anywhere: the app, internet banking, USSD, a branch,
 *  even an ATM or a POS agent.) */
const COMPLAINT_RULES: Rule[] = [
  // Cash an ATM didn't pay out: an ATM withdrawal, at an ATM.
  { key: 'complaintType', value: 'ATM debited, no cash', needs: 'txnType', fits: ['ATM withdrawal'] },
  { key: 'complaintType', value: 'ATM debited, no cash', needs: 'channel', fits: ['ATM'] },
  // A transfer that didn't reach the person is a transfer.
  { key: 'complaintType', value: 'Transfer not received', needs: 'txnType', fits: ['Transfer'] },
  // Cash taken out at an ATM is taken out at an ATM.
  { key: 'txnType', value: 'ATM withdrawal', needs: 'channel', fits: ['ATM'] },
]

/** Answers that fit with anything: the customer doesn't know, or it's none of the options. */
const ANY = new Set(['Other', 'Not sure', 'Something else'])

/** The rules for a form: the complaint form's, or the same for any form with the same details and
 *  options (an uploaded form has none of its own yet). */
function rulesFor(form: Workflow): Rule[] {
  return COMPLAINT_RULES.filter((r) => {
    if (isComplaint(form)) return true
    const a = field(form, r.key)
    const b = field(form, r.needs)
    return !!a?.options?.includes(r.value) && !!b && r.fits.every((f) => b.options?.includes(f))
  })
}

const given = (values: Values, key: string) => {
  const v = values[key]
  return v?.value && !v.skipped ? v.value : undefined
}

/** The rules these answers break. */
function broken(values: Values, form: Workflow): Rule[] {
  return rulesFor(form).filter((r) => {
    const other = given(values, r.needs)
    return given(values, r.key) === r.value && !!other && !ANY.has(other) && !r.fits.includes(other)
  })
}

/** Two (or more) answers that don't fit together: `key`'s answer, and the details it clashes with. */
export type Clash = { key: string; with: string[] }

/** The details the form's rules are about, in the form's order. */
export function agreeing(form: Workflow): string[] {
  const keys = new Set(rulesFor(form).flatMap((r) => [r.key, r.needs]))
  return form.fields.map((f) => f.key).filter((k) => keys.has(k))
}

/** The first clash among these answers, in the form's order (what happened comes first). */
export function clashIn(values: Values, form: Workflow): Clash | undefined {
  const rules = broken(values, form)
  if (!rules.length) return undefined
  const order = form.fields.map((f) => f.key)
  const key = rules.map((r) => r.key).sort((a, b) => order.indexOf(a) - order.indexOf(b))[0]
  const keys = rules.filter((r) => r.key === key).map((r) => r.needs)
  return { key, with: order.filter((k) => keys.includes(k)) }
}

/** The one real answer that fits a detail, given the others (nothing when more than one could). */
function onlyFit(values: Values, form: Workflow, key: string): string | undefined {
  const options = field(form, key)?.options ?? []
  const fit = options.filter((o) => !ANY.has(o) && !broken({ ...values, [key]: { value: o, source: 'customer', at: 0 } }, form).length)
  return fit.length === 1 ? fit[0] : undefined
}

/** A detail as said in "You said it was …": "a transfer on the mobile app". The kind of
 *  transaction and where it happened read together; otherwise what happened; a detail with no
 *  words of its own in quotes. */
export function described(T: Lines, values: Values, keys: string[]): string {
  const words = (key: string) => {
    const value = given(values, key)
    return value ? (T.saidAs[value] ?? `“${value}”`) : undefined
  }
  const kind = keys.includes('txnType') ? words('txnType') : undefined
  const place = keys.includes('channel') ? words('channel') : undefined
  if (kind || place) return [kind, place].filter(Boolean).join(' ')
  return keys.map(words).filter(Boolean).join(', ')
}

/** The two answers to choose between, as buttons: the answer that doesn't fit, and the others. */
export function clashChoices(T: Lines, values: Values, clash: Clash): [string, string] {
  const other = described(T, values, clash.with).replace(/[“”]/g, '')
  return [given(values, clash.key) ?? '', other ? other[0].toUpperCase() + other.slice(1) : '']
}

/** What Assisa says: what doesn't fit, and which one is right. */
export function clashQuestion(T: Lines, values: Values, clash: Clash): string {
  const said = given(values, clash.key) ?? ''
  return T.clash({ known: described(T, values, clash.with), said, means: T.isFor[said] })
}

/** Which side the customer chose: the answer that didn't fit ('new'), the details already given
 *  ('known'), or nothing clear. `aiValues`: the AI's checked reading of the message, if any. */
export function pickSide(T: Lines, values: Values, form: Workflow, clash: Clash, text: string, aiValues?: Map<string, string>): 'new' | 'known' | undefined {
  const t = norm(text).replace(/[.!]+$/, '')
  const [first, second] = clashChoices(T, values, clash).map(norm)
  if (t === first) return 'new'
  if (t === second) return 'known'
  if (/\b(the )?first( one)?\b/.test(t)) return 'new'
  if (/\b(the )?second( one)?\b/.test(t)) return 'known'
  const says = (key: string) => {
    const def = field(form, key)
    const value = given(values, key)
    return !!def && !!value && (matchOption(def, text) === value || aiValues?.get(key) === value)
  }
  const isNew = says(clash.key)
  const isKnown = clash.with.some(says)
  if (isNew && !isKnown) return 'new'
  if (isKnown && !isNew) return 'known'
  return undefined
}

/** The changes once the customer chose. The side they chose stays (as theirs, checked); each
 *  detail on the other side becomes the one answer that fits, or is cleared to be asked again.
 *  `instead`: another answer for the clashing detail that they named ("Transfer not received"). */
export function settle(values: Values, form: Workflow, clash: Clash, side: 'new' | 'known', instead?: string): { updates: ValueUpdate[]; changed: boolean } {
  const keep = side === 'new' ? [clash.key] : clash.with
  const redo = side === 'new' ? clash.with : [clash.key]
  const updates: ValueUpdate[] = keep.map((key) => ({ key, value: { ...values[key], source: 'customer' as const, checked: true } }))
  // Each detail to redo is worked out without the others it may clash with.
  let now: Values = { ...values }
  for (const key of redo) now = { ...now, [key]: { value: '', source: 'customer', at: 0 } }
  let changed = false
  for (const key of redo) {
    const value = (key === clash.key && instead) || onlyFit(now, form, key)
    updates.push({ key, value: { value: value ?? '', source: 'customer' } })
    now = { ...now, [key]: { value: value ?? '', source: 'customer', at: 0 } }
    if (value) changed = true
  }
  return { updates, changed }
}
