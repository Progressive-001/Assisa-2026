// The end of a form filled in on the form-first screen: what the customer confirmed becomes the
// request the staff side shows, the way the conversation made it before. Pure: nothing here touches
// React or the network.
//
// The screen hands over the boxes as they stand (by the box's id), which boxes were corrected, and
// when the customer said yes. No conversation or transcript is ever in it, and none is made up here.

import { formById, notNeeded } from '../../data/forms.ts'
import { addAudit, withValue } from '../request/requestOps.ts'
import { needsDesk } from '../case/caseRules.ts'
import { investigatesHere, kioskEnding } from '../case/investigateHere.ts'
import { isOtherPersonName } from '../assistant/answers.ts'
import { linesFor, type Language } from '../language/lines'
import type { DemoFacts } from './feedback.ts'
import type { AssistedRequest, FieldDef, Workflow } from '../../types.ts'

/** What the form screen reports once the customer has confirmed (apps/form-first: ConfirmedForm). */
export type ScreenResult = {
  /** The form that was actually filled in (the visitor may have switched form on the screen). */
  formId?: string
  /** The language in use when the customer said yes. */
  language?: Language
  values: Record<string, string | boolean>
  correctedFieldIds: string[]
  /** Private boxes (a BVN, a NIN) the customer gave to staff instead of entering. */
  forStaffFieldIds?: string[]
  /** How the answers were really given on the screen: said aloud, typed or tapped, or both. */
  how?: 'voice' | 'text' | 'both'
  /** How many answers were given on the screen (a count, never what was said). */
  answers?: number
  confirmedAt: string
}

/** How the customer really gave their answers, as the request records it: spoken (alone or with typing)
 *  is "speak or type"; only typing and tapping is "type or tap". Never a guess: nothing said is "type or tap". */
export function noticeChoiceOf(result: Pick<ScreenResult, 'how'>): 'voice-or-text' | 'text-touch' {
  return result.how === 'voice' || result.how === 'both' ? 'voice-or-text' : 'text-touch'
}

/** The detail a box belongs to: its id is `key`, `key:option` for a tick box, `key:part` for a name's part. */
const keyOfBox = (id: string) => id.split(':')[0]

const NAME_ORDER = ['first', 'other', 'surname'] as const

/** "05/06/1990" or "05061990" (or "050690") as the form keeps a date: 1990-06-05. Left as it is if it is not one.
 *  A two-digit year is the latest year that is not in the future: "90" is 1990, never 2090. */
export function isoFromWritten(written: string, today: Date = new Date()): string {
  const text = written.trim()
  const m = text.match(/^(\d{2})[/.-](\d{2})[/.-](\d{4})$/) ?? text.match(/^(\d{2})(\d{2})(\d{4})$/) ?? text.match(/^(\d{2})(\d{2})(\d{2})$/)
  if (!m) return text
  const short = 2000 + Number(m[3])
  const year = m[3].length === 2 ? String(short > today.getFullYear() ? short - 100 : short) : m[3]
  const d = new Date(Number(year), Number(m[2]) - 1, Number(m[1]))
  return d.getFullYear() === Number(year) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[1]) ? `${year}-${m[2]}-${m[1]}` : text
}

/** What each detail holds, by its key, in the form the staff side keeps it. A group of tick boxes is
 *  the options ticked; a name written in parts is the whole name; a date is a date. */
export function answersFor(form: Workflow, values: ScreenResult['values']): Record<string, string> {
  const out: Record<string, string> = {}
  for (const def of form.fields) {
    const options = def.options ?? Object.keys(def.place?.ticks ?? {})
    const chosen = options.filter((o) => values[`${def.key}:${o}`] === true)
    let value: string | undefined
    if (chosen.length) {
      value = chosen.join(', ')
    } else if (def.key === 'customerName' && NAME_ORDER.some((part) => typeof values[`customerName:${part}`] === 'string')) {
      const parts = NAME_ORDER.map((part) => values[`customerName:${part}`]).filter((v): v is string => typeof v === 'string' && !!v.trim())
      value = parts.join(' ')
    } else {
      const written = values[def.key]
      value = typeof written === 'string' && written.trim() ? written.trim() : undefined
    }
    if (!value) continue
    out[def.key] = formatted(def, value)
  }
  return out
}

/** A name as screens show it: "Musa Bello", never "MUSA BELLO". Capitals belong on the paper form
 *  only; a name that was typed in its own mix of capitals is left as it is. */
export function displayName(name: string): string {
  if (name !== name.toUpperCase() || name === name.toLowerCase()) return name
  return name.toLowerCase().replace(/\p{L}+/gu, (word) => word[0].toUpperCase() + word.slice(1))
}

function formatted(def: FieldDef, value: string): string {
  if (def.key === 'customerName' || isOtherPersonName(def)) return displayName(value)
  if (def.kind === 'date') return isoFromWritten(value)
  if (def.kind === 'phone') {
    const digits = value.replace(/\D/g, '')
    return digits.length === 11 ? `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}` : value
  }
  if (def.kind === 'money') return value.replace(/[^\d.]/g, '') || value
  return value
}

/**
 * The request the staff side shows: the blank kiosk request, with each detail the customer
 * confirmed, the corrected ones marked, and the confirmation as the customer made it. It is
 * confirmed in the version it holds, so what happens next is what happens after any confirmed form.
 * Optional details left empty are "not provided", as when a customer declined one. A detail that only
 * applies after another answer, and did not apply, is left empty.
 */
export function confirmedFromScreen(blank: AssistedRequest, form: Workflow, result: ScreenResult, choice: 'voice-or-text' | 'text-touch' = 'text-touch'): AssistedRequest {
  const answers = answersFor(form, result.values)
  const corrected = new Set(result.correctedFieldIds.map(keyOfBox))
  const forStaff = new Set((result.forStaffFieldIds ?? []).map(keyOfBox))
  const confirmedAt = Date.parse(result.confirmedAt)
  const at = Number.isFinite(confirmedAt) ? confirmedAt : Date.now()
  let r: AssistedRequest = { ...blank, notice: { choice, at: blank.createdAt }, phase: 'confirmed', asking: null }
  for (const def of form.fields) {
    if (def.route === 'staff-only') continue
    const value = answers[def.key]
    if (value) r = withValue(r, def.key, { value, source: 'customer', ...(corrected.has(def.key) ? { corrected: true } : {}) }, 'Customer')
    // A box that was not needed (the next row of a table when the row before it was empty, a write-in
    // for an option that was not ticked) is empty, never "skipped by the customer".
    else if (notNeeded(def, r.values)) continue
    else if (def.required === false || forStaff.has(def.key)) r = withValue(r, def.key, { value: '', source: 'customer', skipped: true }, 'Customer')
  }
  for (const def of form.fields) {
    if (forStaff.has(def.key) && !answers[def.key]) r = addAudit(r, 'Customer', `Left ${def.label} for staff`, 'The customer chose to give it to staff instead of entering it')
  }
  for (const def of form.fields) {
    if (corrected.has(def.key) && answers[def.key]) r = addAudit(r, 'Customer', `Corrected ${def.label}`, 'Changed after it was first written on the form')
  }
  // What was written and corrected happened when the customer confirmed, not when this request was made.
  const audit = r.audit.map((e, i) => (i < blank.audit.length ? e : { ...e, at }))
  return {
    ...r,
    confirmedVersion: r.version,
    audit: [...audit, { at, actor: 'Customer', action: 'Confirmed the read-back', detail: `Version ${r.version}` }],
  }
}

/** The staff side's one note on the customer's part: which boxes they corrected, and when they said yes. */
export function confirmationNote(request: AssistedRequest): { corrected: string[]; at?: number } {
  const form: Workflow = formById(request.workflowId)
  const label = (key: string) => form.fields.find((f) => f.key === key)?.label ?? key
  const corrected = Object.entries(request.values).filter(([, v]) => v.corrected).map(([key]) => label(key))
  return { corrected, at: request.audit.find((e) => e.action === 'Confirmed the read-back')?.at }
}

/**
 * What the customer's last screen says: their reference or ticket, and one calm line. The customer is
 * never sent back to queue at the desk.
 *  - Until Assisa has finished looking into it (the case is `checking`), only "We're looking into it",
 *    with no number (the reference shown at first is not the one that is final, so none is shown until
 *    it is). Nothing else, and no instruction.
 *  - Then the final line, once: "You're all set", with the reference; and, only when their ID is truly
 *    needed, the one thing to do (show it to any staff member nearby, no queue).
 * With no request there is nothing to refer to, and nothing is said to have been sent.
 */
export function closingFor(request: AssistedRequest | undefined, lang: Language, bankConnected = false) {
  const T = linesFor(lang)
  if (!request) return { sent: false as const, settled: true, line: T.demoNotSent, idNote: undefined, reference: undefined, ticket: undefined, looked: false, canGo: false }
  const looked = kioskEnding(request, { guest: true, bankConnected }) === 'case'
  const ticket = looked ? request.caseFile?.ticket : undefined
  const reference = ticket ?? request.id
  // The case is being looked into, or is about to be: say only that, so the line never flips.
  const looking = request.caseFile ? request.caseFile.state === 'checking' : investigatesHere(request, { guest: true, bankConnected })
  if (looking) return { sent: true as const, settled: false, line: T.kioskLooking, idNote: undefined, reference: undefined, ticket: undefined, looked: false, canGo: true }
  const canGo = looked && !needsDesk(request.caseFile)
  return { sent: true as const, settled: true, line: T.kioskAllSet({ ref: reference }), idNote: canGo ? undefined : T.kioskShowId, reference: request.id, ticket, looked, canGo }
}

/**
 * What goes with the visitor's feedback about a form filled in on the form screen: how it ended, and
 * counts. Only numbers and the name of the situation or form the visitor chose from the kiosk's own
 * list. Never anything the visitor said or typed, and never a value from a box.
 *  - `details`: the boxes filled in (a tick counts as one).
 *  - `messages`: the answers given on the screen (kept under the server's old name).
 *  - `seconds`: from the form being handed over to the screen, to the end.
 *  - `situation`: the situation's title, "Own words", or the form's title.
 */
export function formFirstFacts(input: { result?: Pick<ScreenResult, 'values' | 'answers'>; situation: string; startedAt: number; endedAt: number }): DemoFacts {
  const { result, situation, startedAt, endedAt } = input
  const filled = Object.values(result?.values ?? {}).filter((v) => v === true || (typeof v === 'string' && v.trim() !== '')).length
  const answers = result?.answers
  return {
    ended: result ? 'finished' : 'early',
    details: filled,
    messages: typeof answers === 'number' && Number.isFinite(answers) ? Math.max(0, Math.round(answers)) : 0,
    seconds: Math.max(0, Math.round((endedAt - startedAt) / 1000)),
    situation: situation.trim().slice(0, 80),
  }
}
