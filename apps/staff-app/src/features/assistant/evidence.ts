// The AI's reading of a message, checked against what the customer actually said, and its
// suggested reply, checked before it is said. Used by the engine (agent.ts).

import { fieldDef, LOW_CONFIDENCE, WORKFLOW } from '../../data/workflow'
import { askOrder, field } from '../../data/forms'
import type { FieldDef, Workflow } from '../../types'
import { matchOption, nameFrom, parseAnswer, type Values, type ValueUpdate } from './answers'
import { mentionOf, type Correction } from './corrections'
import type { Intent, Interpretation } from './interpret'
import { offTopic } from './offTopic'
import { amountIn, complaintTypeIn, date, digitWords, type Understanding } from './understand'

/** The AI's suggested reply, if it is safe to say: short, about nothing secret, with no numbers,
 *  links or promises. Assisa's rules still decide what happens next; this only words the moment. */
export function safeReply(reply?: string | null): string | undefined {
  // A dash ("No worries — I was asking…") reads oddly and is said with a jolt: a comma instead.
  const r = reply?.replace(/\s*[—–]\s*|\s+-\s+/g, ', ').replace(/^[,\s]+|[,\s]+$/g, '').replace(/,\s*([.?!])/g, '$1').replace(/\s+/g, ' ').trim()
  if (!r || r.length > 320) return undefined
  if (/\b(pin|password|passcode|otp|bvn|nin|cvv|card number|token)\b/i.test(r)) return undefined
  if (/\d{4,}|https?:|www\.|@/i.test(r)) return undefined
  if (/\b(guarantee|promise|definitely|surely|will be refunded|you will (get|receive)|within \d+|in \d+ (hours|days))\b/i.test(r)) return undefined
  // Never playing along with anything romantic, sexual or rude: a reply that does is dropped. (A
  // polite thank-you for an ordinary kind word is fine.)
  if (offTopic(r) || /\b(?:sweet of you|flattered|darling|dear one|my dear|beautiful|handsome|sweetheart)\b/i.test(r)) return undefined
  // Only Assisa says something was noted, once a value is accepted: never the AI's reply.
  if (/\b(noted|got it|recorded|saved|i(?:'|’)?ve (?:added|changed|updated|corrected|put|written|taken)|i have (?:added|changed|updated|corrected|noted))\b/i.test(r)) return undefined
  return r
}

// ── The AI's reading, checked ─────────────────────────────────────────
// With AI understanding on, an OpenAI model says what the message means (interpret.ts). Every value
// it returns is put through the same parsers as typed answers, and must really be in what the
// customer said (or, for a spelling fix, close to what Assisa had): it can't invent a detail.

export type AIRead = {
  intent: Intent
  /** Checked values, in the engine's format. */
  values: Map<string, string>
  /** The customer's own words for each value (shown in "you said …" checks). */
  heard: Map<string, string>
  /** How strongly the customer's words support each value (see evidenceFor). */
  evidence: Map<string, number>
  correcting: Set<string>
  askFor: FieldDef[]
  declined: Set<string>
  story?: string
  other?: string
}

/** Questions about what happened, where a longer answer adds to the customer's own words. */
export const STORY_FIELDS = new Set(['complaintType', 'amount', 'txnDate', 'channel', 'resolution'])

/** Details the story reader guesses (with a confidence), rather than takes as said. */
export const GUESSABLE: Record<keyof Understanding, true> = { complaintType: true, txnType: true, amount: true, txnDate: true, channel: true, resolution: true, phone: true, accountNumber: true }

export const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export const wordsOf = (s: string) => plain(s).split(/[^\p{L}\d]+/u).filter(Boolean)

/** The same word misheard or misspelt: at most 2 letters different. */
export function near(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2 || Math.min(a.length, b.length) < 4) return a === b
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = row
  }
  return prev[b.length] <= 2
}

/** Is this value really in what the customer said (or a spelling fix of what Assisa had)? */
export function grounded(def: FieldDef, value: string, text: string, old?: string): boolean {
  const compact = (s: string) => plain(digitWords(s)).replace(/[^a-z0-9]/g, '')
  if (def.kind === 'phone' || def.kind === 'account' || def.kind === 'reference') {
    const want = compact(value)
    return compact(text).includes(want) || (/^\d{10,}$/.test(want) && compact(text).includes(want.slice(-10)))
  }
  if (def.kind === 'email') return compact(text).includes(compact(value.split('@')[0]))
  if (def.kind === 'money') {
    // Assisa's own reading of the words agrees ("two fifty thousand" = 250,000).
    if (amountIn(text, true)?.value === value) return true
    const said = digitWords(text).replace(/(\d),(?=\d{3})/g, '$1')
    const numbers = (said.match(/\d+(?:\.\d+)?/g) ?? []).map(Number)
    if (!numbers.length) return /thousand|million|hundred|naira/i.test(text)
    const n = Number(value)
    return numbers.some((x) => n === x || n === x * 1000 || n === x * 1_000_000)
  }
  const said = new Set(wordsOf(text))
  const had = wordsOf(old ?? '')
  const words = wordsOf(value)
  const ok = words.filter((w) => said.has(w) || had.some((o) => near(o, w)))
  return def.kind === 'address' ? ok.length >= Math.ceil(words.length * 0.6) : ok.length === words.length
}

/** An AI value with no evidence from the rules: kept only as unconfirmed, to be checked with the customer. */
export const UNCONFIRMED = 0

/** How strongly what the customer said supports this value: a confidence from the rules' own
 *  reading (1 when it is plainly there), UNCONFIRMED when only the AI reads it that way, or
 *  undefined when it isn't supported at all (refused). */
export function evidenceFor(def: FieldDef, value: string, heard: string, text: string, old?: string): number | undefined {
  if (def.kind === 'date') {
    const fromText = date(text)
    if (fromText?.value === value) return fromText.confidence
    // The AI's words for the day must be the customer's own words, read by the same date reader.
    const said = new Set(wordsOf(digitWords(text)))
    if (!wordsOf(digitWords(heard)).every((w) => said.has(w))) return undefined
    return date(heard)?.confidence
  }
  // What went wrong is the heart of the complaint: only a plain statement (or the option itself)
  // counts; anything the AI reads into it is checked with the customer first.
  if (def.key === 'complaintType') return complaintTypeIn(text)?.value === value || text.trim().toLowerCase() === value.toLowerCase() ? 1 : UNCONFIRMED
  if (def.kind === 'choice') return matchOption(def, text) === value ? 1 : UNCONFIRMED
  if (def.kind === 'money') {
    // Words that could be read two ways ("twelve five", "one million two") stay unsure whoever
    // read them: Assisa asks "Do you mean ₦12,500?" before it counts.
    const own = amountIn(text, true)
    if (own?.value === value && own.confidence < LOW_CONFIDENCE) return own.confidence
  }
  return grounded(def, value, text, old) ? 1 : undefined
}

/** The AI's interpretation, with every value checked; nothing if it couldn't tell. */
/**
 * The AI may take the customer's name at the start of a spoken email for the name itself, and
 * keep only the rest: "Adeniyi Adejumo, two two one at gmail dot com" → "221@gmail.com". When
 * Assisa's own reading of the words is the same address with the customer's name in front
 * ("adeniyiadejumo221@gmail.com"), that is the email they said. Only their name counts as the
 * missing part, so other words ("the email should be…") never get into an address.
 */
export function emailWithName(aiEmail: string, text: string, names: string[]): string {
  const own = parseAnswer(fieldDef('email'), text)
  if (!own || own === aiEmail) return aiEmail
  const [aiLocal, aiDomain] = aiEmail.split('@')
  const [ownLocal, ownDomain] = own.split('@')
  if (aiDomain !== ownDomain || !ownLocal.endsWith(aiLocal) || ownLocal === aiLocal) return aiEmail
  const front = ownLocal.slice(0, ownLocal.length - aiLocal.length).replace(/[._-]+$/, '')
  const squash = (s: string) => plain(s).replace(/[^a-z]/g, '')
  const isName = names.some((n) => {
    const parts = plain(n).split(/\s+/).map(squash).filter(Boolean)
    return parts.length > 0 && (front === parts.join('') || front === [...parts].reverse().join('') || parts.includes(front))
  })
  return isName ? own : aiEmail
}

export function readAI(ai: Interpretation | undefined, values: Values, text: string, form: Workflow = WORKFLOW): AIRead | undefined {
  if (!ai || ai.intent === 'unclear') return undefined
  // Only details on this form count, whatever the AI read.
  const order = askOrder(form)
  const read: AIRead = { intent: ai.intent, values: new Map(), heard: new Map(), evidence: new Map(), correcting: new Set(), askFor: [], declined: new Set() }
  // The customer's name, as Assisa has it or as said in this message: emails often start with it.
  const names = [values.customerName?.value, ai.details.find((d) => d.field === 'customerName')?.value].filter((n): n is string => typeof n === 'string' && !!n.trim())
  for (const d of ai.details) {
    if (!order.includes(d.field) || typeof d.value !== 'string') continue
    const def = field(form, d.field)!
    let value = def.key === 'customerName' ? nameFrom(d.value) : parseAnswer(def, d.value)
    if (value && def.kind === 'email') value = emailWithName(value, text, names)
    if (!value) continue
    const evidence = evidenceFor(def, value, d.value, text, values[def.key]?.value)
    if (evidence === undefined) continue
    read.values.set(def.key, value)
    read.evidence.set(def.key, evidence)
    read.heard.set(def.key, d.value)
    if (d.is_correction) read.correcting.add(def.key)
  }
  // A detail to ask about must be one the customer named; "something is wrong" names none.
  const named = (k: string) => {
    const re = mentionOf(field(form, k)!, form)
    return !!re && new RegExp(re.source, re.flags.replace('g', '')).test(text)
  }
  read.askFor = ai.ask_for.filter((k) => order.includes(k) && !read.values.has(k) && (named(k) || values[k]?.skipped)).map((k) => field(form, k)!)
  for (const k of ai.declined) if (order.includes(k) && !field(form, k)!.required) read.declined.add(k)
  const story = ai.story?.trim()
  if (story && story.length >= 8) read.story = story
  if (ai.intent === 'other_service' && ai.other_service?.trim()) read.other = ai.other_service.trim()
  return read
}

/** Details the AI found that change what Assisa has. `includeNew`: details never given count too. */
export function aiChanges(read: AIRead, values: Values, current: string | undefined, includeNew: boolean, form: Workflow = WORKFLOW): Correction | undefined {
  const changes: Extract<Correction, { update: ValueUpdate }>[] = []
  for (const [key, value] of read.values) {
    if (key === current) continue
    const old = values[key]
    if (old?.value && old.value.toLowerCase() === value.toLowerCase()) continue
    if (!old?.value && !old?.skipped && !includeNew) continue
    // A detail the customer gave is changed only when they mean to change it, and with clear
    // evidence; a different value the AI happens to read is not enough. (A guess from the story
    // may be replaced by what they say outright.)
    const evidence = read.evidence.get(key) ?? UNCONFIRMED
    if (evidence < LOW_CONFIDENCE) continue
    if (old?.value && old.source !== 'ai-inferred' && !(read.correcting.has(key) || read.intent === 'correction')) continue
    const def = field(form, key)
    if (!def) continue
    changes.push({ def, update: { key, value: { value, source: 'customer' } }, adding: !old?.value })
  }
  if (changes.length) return { ...changes[0], also: changes.slice(1) }
  const ask = read.askFor.find((d) => d.key !== current)
  if (ask) return { ask, adding: !values[ask.key]?.value }
  return undefined
}
