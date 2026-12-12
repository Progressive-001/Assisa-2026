// What the form-first screen asks the kiosk when a visitor says or types something for a box: read it
// with the kiosk's own tested rules (assistant/answers.ts, understand.ts), the same ones that read
// an answer beside the paper, in English and Pidgin. The screen (apps/form-first, a separate
// workspace) imports nothing from here: the kiosk hands it this function.
//
// It returns the value as the BOX wants it, never the sentence:
//   a date       05/06/1990 in a written box, or the digits 05061990 in letter cells
//   an amount    naira as digits: 5000
//   a phone      11 digits
//   an email     in lower case
//   a name       in capitals when the form says CAPITAL LETTERS
//   a choice     the printed options said, in English or Pidgin
// and `null` when it cannot read the answer, so a sentence is never written in a short box.

import type { FieldDef, Workflow } from '../../types.ts'
import { LOW_CONFIDENCE } from '../../data/workflow.ts'
import { isOtherPersonName, matchOption, nameFrom, parseAnswer, yesNo } from '../assistant/answers.ts'
import { asksForState, stateAnswer, statesInAddress } from '../assistant/states.ts'
import { accountIn, amountIn, date, emailIn, namedDay, phoneIn } from '../assistant/understand.ts'

/** The part of a form-first box this needs to know (written out here, as formFirstForm.ts does, so
 *  neither app imports the other's source). */
export type ScreenBox = {
  id: string
  type: string
  label: string
  kind?: string
  cellFormat?: string
  cellCount?: number
  tickGroup?: string
  tickOptionLabel?: string
}

/** What the box is given: its value as written, the options ticked, or nothing; `unsure` for a guess.
 *  `used`: the words it was read from, so that the box beside it is not read from them again. */
export type ScreenReading = { value: string | boolean | string[] | null; unsure?: boolean; used?: string }

const KINDS = new Set(['choice', 'money', 'date', 'text', 'longtext', 'phone', 'account', 'email', 'address', 'reference'])

/** The detail this box belongs to: by its id (`key`, or `key:option` for a tick, or `key:part` for a
 *  name's parts), in the form the visitor chose; or, for a form the kiosk does not hold, as the
 *  box says it is. */
function detailOf(form: Workflow | undefined, box: ScreenBox): FieldDef | undefined {
  const key = box.tickGroup ?? box.id.split(':')[0]
  const found = form?.fields.find((f) => f.key === key)
  if (found) return found
  if (box.type === 'tick') return undefined
  const kind = KINDS.has(box.kind ?? '') ? (box.kind as FieldDef['kind']) : 'text'
  return { key, label: box.label, kind, route: 'ai', required: false, critical: false }
}

/** The options printed for a detail: its own, or the tick boxes the form has beside it. */
const optionsOf = (def: FieldDef) => def.options ?? Object.keys(def.place?.ticks ?? {})

const isoToSlashes = (iso: string) => {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?'
const DAY_MONTH = `\\d{1,2}(?:st|nd|rd|th)?(?:\\s+of)?\\s+${MONTH}`
const MONTH_DAY = `${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?`

/** "28 11 2026" (or, as the whole answer, "28 11 26"): a day, a month and a year with only spaces
 *  between them. Nothing when the numbers cannot be a calendar day. */
function spacedDate(text: string): { words: string; slashes: string } | undefined {
  const m = text.match(/\b(\d{1,2})\s+(\d{1,2})\s+(\d{4})\b/) ?? text.trim().replace(/[.!]+$/, '').match(/^(\d{1,2})\s+(\d{1,2})\s+(\d{2})$/)
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 31 || Number(m[2]) < 1 || Number(m[2]) > 12) return undefined
  return { words: m[0], slashes: `${m[1]}/${m[2]}/${m[3]}` }
}

/** A box that holds a date of birth: it needs its year, and a day and month alone are not enough. */
const BIRTH = /\b(birth|born|dob)\b/i

/**
 * A date in the box's own format: DD/MM/YYYY written, or the digits in cells (DDMMYY in six). Dates
 * are read day first ("5/6/90" is 5 June 1990). A day and month with no year is the most recent past
 * one, and is checked with the customer; a date of birth with no year is not guessed at all.
 */
function dateIn(text: string, box: ScreenBox): ScreenReading | null {
  const birth = BIRTH.test(`${box.id} ${box.label}`)
  // What was said is read after a few rewrites ("05061990" is "05/06/1990"; "5 june 90" is "5 june
  // 1990" in a date of birth). `rewrites` remembers the words as they were said, so that `used` is
  // always the literal text that was consumed, never the rewritten form.
  const rewrites = new Map<string, string>()
  let said = text
  const compact = said.match(/\b(\d{2})(\d{2})(\d{4})\b/)
  if (compact) {
    const slashes = `${compact[1]}/${compact[2]}/${compact[3]}`
    said = said.replace(compact[0], slashes)
    rewrites.set(slashes, compact[0])
  }
  // Numbers with only spaces between them ("28 11 2026") are a date too, read day first.
  const spaced = spacedDate(said)
  if (spaced) {
    said = said.replace(spaced.words, spaced.slashes)
    rewrites.set(spaced.slashes, spaced.words)
  }
  // A year of two digits after a month ("5 june 90") is only taken in a date of birth, where it is
  // the latest such year not in the future; elsewhere "28 november 20" is a date and an amount.
  // Also "June 5 90", and a full stop after it ("5 june 90.").
  const short = birth ? said.match(new RegExp(`\\b(${DAY_MONTH}|${MONTH_DAY}),?\\s+(\\d{2})[.!\\s]*$`, 'i')) : null
  if (short) {
    const guess = 2000 + Number(short[2])
    const year = guess > new Date().getFullYear() ? guess - 100 : guess
    const longer = `${short[1]} ${year}`
    said = said.replace(short[0], longer)
    rewrites.set(longer, short[0].replace(/[.!\s]+$/, ''))
  }
  const found = date(said)
  if (!found || found.confidence < 0.5) return null
  const named = namedDay(said)
  const noYear = !!named && named.heard === found.heard && named.year === undefined
  if (noYear && birth) return null
  const unsure = found.confidence < LOW_CONFIDENCE || noYear
  const written = isoToSlashes(found.value)
  const heard = found.heard ? rewrites.get(found.heard) ?? found.heard : undefined
  const used = heard && text.toLowerCase().includes(heard.toLowerCase()) ? heard : undefined
  if (box.type !== 'cells') return { value: written, unsure, used }
  const digits = written.replace(/\//g, '')
  return { value: box.cellCount === 6 ? digits.slice(0, 4) + digits.slice(6) : digits, unsure, used }
}

/** What was said with its date taken out, so that no part of a date is read as an amount: "28 11 2026",
 *  and "28 november" (with its two-digit year when an amount follows: "28 nov 26 5000"). */
function withoutDate(text: string): string {
  const spaced = spacedDate(text)
  if (spaced) return text.replace(spaced.words, ' ')
  const named = namedDay(text)?.heard
  if (!named) return text
  const at = text.indexOf(named) + named.length
  const year = text.slice(at).match(/^,?\s+\d{2}(?=\s+\d)/)
  return text.slice(0, text.indexOf(named)) + ' ' + text.slice(at + (year ? year[0].length : 0))
}

/** Naira, as digits. The words of a date ("28 november") are never an amount, so they are set aside. */
function moneyIn(text: string, box: ScreenBox): ScreenReading | null {
  const found = amountIn(withoutDate(text), true)
  if (!found) return null
  const value = box.type === 'cells' ? String(Math.round(Number(found.value))) : found.value
  return { value, unsure: found.confidence < LOW_CONFIDENCE, used: found.heard }
}

/** A name, in capitals where the form says so. */
function nameWritten(form: Workflow | undefined, value: string | undefined): ScreenReading | null {
  if (!value) return null
  return { value: form?.capitalLetters ? value.toUpperCase() : value }
}

/** The options named in what was said: one for a single choice, every one named otherwise. */
function ticksIn(def: FieldDef, text: string): ScreenReading | null {
  const options = optionsOf(def)
  if (!options.length) return null
  const lowered = options.map((o) => o.toLowerCase())
  // Yes or no, as Nigerians say them ("yes o", "na so", "no be so", "e correct").
  if (lowered.length === 2 && lowered.includes('yes') && lowered.includes('no')) {
    const said = yesNo(text)
    return said ? { value: [said === 'yes' ? options[lowered.indexOf('yes')] : options[lowered.indexOf('no')]] } : null
  }
  if (def.kind === 'choice') {
    const chosen = matchOption({ ...def, options }, text)
    return chosen ? { value: [chosen] } : null
  }
  const chosen = options.filter((o) => matchOption({ ...def, options: [o] }, text) === o)
  return chosen.length ? { value: chosen } : null
}

/** The reader the kiosk gives the form-first screen, for the form the visitor chose. */
export function understandFor(form: Workflow | undefined) {
  return (box: ScreenBox, text: string): ScreenReading | null => {
    const def = detailOf(form, box)
    if (!def) return null
    if (box.type === 'tick') return ticksIn(def, text)

    switch (def.kind) {
      case 'date':
        return dateIn(text, box)
      case 'money':
        return moneyIn(text, box)
      case 'phone': {
        const phone = phoneIn(text)
        return phone ? { value: phone.replace(/\D/g, '') } : null
      }
      case 'account': {
        const account = accountIn(text)
        return account ? { value: account } : null
      }
      case 'email': {
        const email = emailIn(text)
        return email ? { value: email.toLowerCase() } : null
      }
      default:
    }

    // A person's name: the customer's, or its parts (surname, first name, other names).
    if (def.key === 'customerName') return nameWritten(form, nameFrom(text))
    const written = parseAnswer(def, text)
    if (written === undefined) return null
    if (isOtherPersonName(def)) return nameWritten(form, written)
    if (def.kind === 'address') return { value: statesInAddress(written) }
    return { value: asksForState(box.label) ? stateAnswer(written) : written }
  }
}
