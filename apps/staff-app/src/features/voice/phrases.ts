// The phrase list: every fixed line Assisa can say in her own voice, in English and Nigerian Pidgin,
// as the owner's kit needs it (docs/VOICE_EVALUATION.md):
//   · to check (a native speaker reads the Pidgin), to approve, and to record once (scripts/
//     record-voice.mjs -- --phrases), so the most frequent ones cost nothing and play at once;
//   · with her recorded pieces for "Read it to me" (digits, number words, dates, letters: `pieces` in
//     en.ts), listed last and recorded with `-- --pieces`; they are not approved lines;
//   · written out to docs/voice/phrases.csv by `npm run voice:phrases` (a test keeps that file current).
//
// Only lines that pass the approved-lines check (features/privacy/approvedLines.ts) are listed: a line
// with a place for the customer's detail is listed only as it is said with that place empty or filled
// with Assisa's own words ("Good morning.", "Thank you."), never with anyone's details.
//
// Read by scripts too, so its imports name their files in full (.ts).

import { EN } from '../language/lines/en.ts'
import { PCM } from '../language/lines/pcm.ts'
import { isApprovedLine, spokenLines, VOICE_SAMPLE } from '../privacy/approvedLines.ts'
import { WORKFLOW } from '../../data/workflow.ts'

export type Phrase = {
  language: 'en' | 'pcm'
  /** Where it comes from: its name in the language file ("natural.declined"), or the form's question. */
  group: string
  text: string
  /** Said often in a conversation: worth recording first (npm run voice:record -- --phrases). */
  frequent: boolean
  /** One of her recorded pieces for "Read it to me" (its name in `pieces`, en.ts): joined on the
   *  tablet, recorded with `--pieces`, and never a line for the outside voice. */
  piece?: string
}

/** What an open place may hold that isn't the customer's (as approvedLines.ts allows). */
const FILLS: Record<string, readonly unknown[]> = { partOfDay: ['morning', 'afternoon', 'evening'], guest: [true, false], kiosk: [true, false], box: [true, false] }

/** A line said with its open places empty, then with each allowed filling; only well-formed results. */
function openLines(line: (v: unknown) => unknown, more: Record<string, readonly unknown[]> = {}): string[] {
  const out: string[] = []
  const say = (given: Record<string, unknown>) => {
    try {
      const said = line(new Proxy(given, { get: (target, key) => (typeof key === 'string' && key in target ? target[key] : '') }))
      if (typeof said === 'string') out.push(said)
    } catch {
      // Needs the customer's details (a list, a number): not a fixed line.
    }
  }
  say({})
  for (const [place, values] of Object.entries({ ...FILLS, ...more })) for (const value of values) say({ [place]: value })
  return out
}

/** A line as written, tidied; undefined if leaving its places empty left it broken ("I've noted ."). */
function wellFormed(text: string): string | undefined {
  const t = text.replace(/\s+/g, ' ').trim()
  if (!t || /\b(your|the) (is|are|on|dey|wey)\b/i.test(t) || /\s[.,:;?!]|[,:]\s*[.?!]?$|“\s*”|\(\s*\)|^[.,:;]|\s{2}/.test(t) || !/[\p{L}]/u.test(t)) return undefined
  return t
}

/** The groups said often in a conversation (recorded first). */
const FREQUENT = /^(natural\.|staffReadsDetails$|readItOffer$|nameSpellOrType$|onScreenNotedYour$|aboutDetailOnScreen$|isOnScreenRight$|thanks$|okay$|thatsOkay$|whatHelp$|tellWhatHappened$|isEverythingCorrect$|unclear$|yesOrNo$|continueWithout$)/

/** Bank Privacy Mode's safe lines that name a question of the complaint form ("Your phone number is
 *  on the screen."): said often there, so listed (and recorded) with each of the form's labels. */
const DETAIL_KINDS = new Set(['account', 'phone', 'email', 'address', 'date', 'money', 'reference'])
const ON_SCREEN = /^(onScreenNotedYour|aboutDetailOnScreen|isOnScreenRight)$/
const LABELS = WORKFLOW.fields.filter((f) => DETAIL_KINDS.has(f.kind)).map((f) => f.label.toLowerCase())
/** A guess checked before it is written ("Shall I put transfer?"): listed with each of the complaint
 *  form's choices, as she says them in a sentence (what happened is checked in its own words). */
const GUESSES = WORKFLOW.fields
  .flatMap((f) => (f.kind === 'choice' && f.key !== 'complaintType' ? (f.options ?? []) : []))
  .filter((o) => o !== 'Not sure')
  .map((o) => (/^\p{Lu}\p{Ll}/u.test(o) ? o[0].toLowerCase() + o.slice(1) : o))

function walk(lines: unknown, group: string, language: Phrase['language'], into: Map<string, Phrase>, depth = 0) {
  const keep = (text: string) => {
    const t = wellFormed(text)
    if (!t) return
    const had = into.get(`${language}|${t}`)
    // The same words from two places: listed once, and frequent if either place is.
    if (had) return void (had.frequent ||= FREQUENT.test(group))
    if (!isApprovedLine(t)) return
    into.set(`${language}|${t}`, { language, group, text: t, frequent: FREQUENT.test(group) })
  }
  if (typeof lines === 'string') return keep(lines)
  if (typeof lines === 'function') return openLines(lines as (v: unknown) => unknown, ON_SCREEN.test(group) ? { label: LABELS } : group === 'guessCheck' ? { value: GUESSES } : {}).forEach(keep)
  if (!lines || typeof lines !== 'object' || depth > 4) return
  for (const [key, value] of Object.entries(lines)) walk(value, Array.isArray(lines) ? group : group ? `${group}.${key}` : key, language, into, depth + 1)
}

let list: Phrase[] | undefined
/** Every approved fixed line, English first, in the language files' order. */
export function phraseList(): Phrase[] {
  if (list) return list
  const into = new Map<string, Phrase>()
  walk(spokenLines(EN), '', 'en', into)
  walk({ voiceSample: VOICE_SAMPLE }, '', 'en', into)
  for (const f of WORKFLOW.fields) walk({ question: f.question, simpler: f.simpler, askFor: f.askFor, hint: f.hint }, `form.${f.key}`, 'en', into)
  walk(spokenLines(PCM), '', 'pcm', into)
  for (const f of WORKFLOW.fields) walk({ question: f.pcm?.question, simpler: f.pcm?.simpler, askFor: f.pcm?.askFor }, `form.${f.key}`, 'pcm', into)
  // Her recorded pieces, last: not approved lines (they are never sent to be said), only recorded.
  const pieces = (['en', 'pcm'] as const).flatMap((language) => Object.entries((language === 'en' ? EN : PCM).pieces).map(([piece, text]): Phrase => ({ language, group: `pieces.${piece}`, text, frequent: false, piece })))
  list = [...into.values(), ...pieces]
  return list
}

const cell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)

/** The list as a spreadsheet: a column for the native speaker's check is left empty for him. */
export function phrasesCsv(): string {
  const rows = phraseList().map((p) => [p.language, p.group, p.frequent ? 'yes' : '', p.text, ''].map(cell).join(','))
  return ['language,group,record first,text,checked by a native speaker (Pidgin)', ...rows].join('\n') + '\n'
}
