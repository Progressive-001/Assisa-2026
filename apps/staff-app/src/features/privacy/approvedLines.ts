// The lines the outside voice may be asked to say in Bank Privacy Mode: approved, fixed lines only.
//
// A line is approved when it is made up, end to end, of Assisa's own fixed wording and nothing else:
//   · the lines in the language files (en.ts, pcm.ts) that take no detail of the customer's;
//   · the same lines with their open places left empty ("Thank you." for "Thank you, Emmanuel."),
//     or filled with something that isn't the customer's (the time of day, a question's label);
//   · the questions, hints and choices of the bank's own forms, in each language they are written in.
// Anything with a customer's name, amount, date, number, address or answer in it is not on the list,
// because no fixed line contains one. Such a line is shown on the screen, and she says a safe fixed
// line in its place, in the same voice (features/voice/tts/oneVoice.ts); it is never sent to be spoken.
//
// The SERVER decides with this list (server/voiceProxy.ts: /api/tts refuses anything else from a
// signed-in session). The browser uses the same list only to know in advance what will be refused,
// so the customer doesn't wait for a refusal.
//
// This file is read by the server too, so its imports name their files in full (.ts).

import { WORKFLOW } from '../../data/workflow.ts'
import type { FieldDef } from '../../types.ts'
import { EN } from '../language/lines/en.ts'
import { PCM } from '../language/lines/pcm.ts'
import { FORM_LINES } from '../voice/formLines.ts'
import { speakable } from '../voice/speakable.ts'

/** A form's own wording: its name, and each question's label, wordings, hint and choices. */
export type FormWords = { name?: string; fields: readonly Pick<FieldDef, 'label' | 'question' | 'simpler' | 'askFor' | 'hint' | 'options' | 'pcm'>[] }

/** The sample line Voice settings plays ("Hear a sample"). */
export const VOICE_SAMPLE = 'Good morning. I’m Assisa, the bank’s digital assistant, and I’m here to make this easier.'

/** What a line is compared by: its words, whatever the quote marks, capitals and spacing. */
const words = (text: string) =>
  text
    .replace(/[’‘`]/g, "'")
    .replace(/[“”"•]/g, '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)

/** A line as written, and as it is said aloud (speakable.ts: "POS" as "P O S", "₦" as "naira"). */
const forms = (text: string) => [text, speakable(text)]

function add(to: Set<string>, text: unknown) {
  if (typeof text !== 'string' || !text.trim()) return
  for (const form of forms(text)) {
    const whole = words(form)
    if (whole.length) to.add(whole.join(' '))
    // Its sentences too: her messages are often two fixed lines said one after the other.
    for (const sentence of form.split(/(?<=[.!?…:])\s+/)) {
      const part = words(sentence)
      if (part.length) to.add(part.join(' '))
    }
  }
}

/** What an open place in a line may be filled with, that is not the customer's: by the place's name. */
type Fills = Record<string, readonly unknown[]>
const ALWAYS: Fills = {
  partOfDay: ['morning', 'afternoon', 'evening'],
  guest: [true, false],
  kiosk: [true, false],
  box: [true, false],
}

/** A line with open places, said with nothing in them, and with each allowed filling in turn. A
 *  line that can't be said that way (it needs a list, a number) is simply left off the list. */
function addOpen(to: Set<string>, line: (v: unknown) => unknown, fills: Fills) {
  const say = (given: Record<string, unknown>) => {
    try {
      add(to, line(new Proxy(given, { get: (target, key) => (typeof key === 'string' && key in target ? target[key] : '') })))
    } catch {
      // Not a line that can be said without the customer's details.
    }
  }
  say({})
  for (const [place, values] of Object.entries(fills)) for (const value of values) say({ [place]: value })
}

function addAll(to: Set<string>, lines: unknown, fills: Fills, depth = 0) {
  if (typeof lines === 'string') return add(to, lines)
  if (typeof lines === 'function') return addOpen(to, lines as (v: unknown) => unknown, fills)
  if (!lines || typeof lines !== 'object' || depth > 4) return
  for (const value of Object.values(lines)) addAll(to, value, fills, depth + 1)
}

/** Her lines in a language, without her recorded pieces (`pieces`: digits, number words, letters,
 *  months, for "Read it to me", joined on the tablet). Those are never lines for the outside voice:
 *  approved, they would let a phone number or a spelled name through as a run of "fixed" words. */
export function spokenLines<T extends { pieces?: unknown }>(L: T): Omit<T, 'pieces'> {
  const { pieces: _pieces, ...rest } = L
  return rest
}

const LANGUAGES = [spokenLines(EN), spokenLines(PCM)] as const
/** Places filled with Assisa's own words: where on the screen something can be read again. */
const OWN: Fills = { ...ALWAYS, where: LANGUAGES.map((L) => L.yourDetails) }

/** A label as Assisa says it inside a sentence ("Phone number" → "phone number"). */
const inSentence = (label: string) => [label, label.toLowerCase(), label ? label[0].toLowerCase() + label.slice(1) : label]

/** A form's fixed wording: its questions as written, and Assisa's lines about its labels. */
function formLines(form: FormWords): Set<string> {
  const to = new Set<string>()
  const labels = [...new Set(form.fields.flatMap((f) => inSentence(f.label)))]
  const name = (form.name ?? '').trim().replace(/[.!?]+$/, '')
  for (const L of LANGUAGES) {
    const titles = name ? [...new Set(inSentence(name).flatMap((n) => [n, L.formTitle({ name: n })]))] : []
    // Her own lines that name a question's label or the form ("What is the …?", "Let's fill in your …").
    addAll(to, L, { label: labels, form: titles })
    for (const f of form.fields) {
      // The choices, said aloud after the question: "Is it A, B, or C?".
      if (f.options?.length) {
        for (const option of f.options) add(to, option)
        add(to, L.choicesAre({ options: L.orList({ items: f.options }) }))
        add(to, L.choicesAre({ options: L.orList({ items: f.options.map((o) => o.toLowerCase()) }) }))
        // A guess checked before it is written ("Shall I put transfer?"): the option, in a sentence.
        for (const option of f.options) add(to, L.guessCheck({ value: /^\p{Lu}\p{Ll}/u.test(option) ? option[0].toLowerCase() + option.slice(1) : option }))
      }
    }
  }
  for (const f of form.fields) {
    for (const line of [f.question, f.simpler, f.askFor, f.hint, f.pcm?.question, f.pcm?.simpler, f.pcm?.askFor]) add(to, line)
  }
  return to
}

let fixed: Set<string> | undefined
/** Assisa's own fixed lines, in every language, with the complaint form's wording. */
function fixedLines(): Set<string> {
  if (fixed) return fixed
  const to = new Set<string>()
  for (const L of LANGUAGES) addAll(to, L, OWN)
  add(to, VOICE_SAMPLE)
  addAll(to, FORM_LINES, {})
  for (const line of formLines(WORKFLOW)) to.add(line)
  fixed = to
  return to
}

const ofForm = new WeakMap<FormWords, Set<string>>()
function linesOf(form: FormWords): Set<string> {
  let lines = ofForm.get(form)
  if (!lines) ofForm.set(form, (lines = formLines(form)))
  return lines
}

/** No fixed line is longer than this many words (a longer run can't be one). */
const LONGEST = 220

/**
 * Is this line approved for the outside voice? True only when the whole of it, from the first word
 * to the last, is fixed lines one after another. `others`: the bank's published forms (the complaint
 * form is always included).
 */
export function isApprovedLine(text: string, others: readonly FormWords[] = []): boolean {
  const said = words(text)
  if (!said.length) return false
  const lists = [fixedLines(), ...others.map(linesOf)]
  const known = (line: string) => lists.some((list) => list.has(line))
  // Reached: the words before this place are fixed lines, end to end.
  const reached = new Array<boolean>(said.length + 1).fill(false)
  reached[0] = true
  for (let from = 0; from < said.length; from++) {
    if (!reached[from]) continue
    let run = ''
    for (let to = from; to < said.length && to - from < LONGEST; to++) {
      run = run ? `${run} ${said[to]}` : said[to]
      if (known(run)) reached[to + 1] = true
    }
    if (reached[said.length]) return true
  }
  return reached[said.length]
}
