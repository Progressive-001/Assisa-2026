// De-identification, for Bank Privacy Mode's conversation path (features/assistant/converse.ts,
// server/converse.ts): when her fixed lines don't cover what a customer said ("What happens next?",
// a worry, a question about a box on an uploaded form), a model may PHRASE her reply. Before anything
// leaves, every personal value in the customer's sentence is replaced with a placeholder:
//
//   [NAME] [PHONE] [EMAIL] [ADDRESS] [ACCOUNT] [REFERENCE] [AMOUNT] [DATE] [NUMBER] [DETAIL]
//
// The browser does it first, knowing the customer's own details (their name, what they gave); the
// server does it again with the same rules, trusting nothing the browser sent. Secrets (PIN, OTP,
// BVN, NIN, card numbers, passwords) were already taken out by `redact` (understand.ts), and are
// taken out again here.
//
// `checkReply` is the gate on the way back: a generated reply is voiced only if it holds no personal
// value, no placeholder, no number beyond a small one, no link or email, and no promise.
//
// This file is read by the server too, so its imports name their files in full (.ts).

import { digitWords, redact } from './removal.js'

export const PLACEHOLDERS = ['[NAME]', '[PHONE]', '[EMAIL]', '[ADDRESS]', '[ACCOUNT]', '[REFERENCE]', '[AMOUNT]', '[DATE]', '[NUMBER]', '[DETAIL]'] as const

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const NUM_WORD = String.raw`(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|half|a|and)`
const MONTH = String.raw`(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)`
const DAY = String.raw`(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)`

/** In order: the most specific first, so an email's digits aren't taken for a phone number. */
const RULES: [RegExp, string][] = [
  // An email, written or said ("emmanuel tosin thirty seventeen at gmail dot com": the spoken words
  // before "at" go too).
  [/[\p{L}\d._%+-]+@[\p{L}\d-]+(?:\.[\p{L}\d-]+)*\.\p{L}{2,}/giu, '[EMAIL]'],
  [/(?:\b(?!(?:email|e-mail|is|my|and|it|address)\b)\p{L}+\s+){0,4}\p{L}+\s+at\s+\p{L}+\s+dot\s+(?:com|net|org|ng|co|edu|gov|io)(?:\s+dot\s+[a-z]{2,3})?\b/giu, '[EMAIL]'],
  [/\b(?:https?:\/\/|www\.)\S+/gi, '[EMAIL]'],
  // A reference: letters and digits together (FT2345678, TRF/2026/1188), or "reference …" and a code.
  [/\b(?=[A-Z0-9/-]*\d)(?=[A-Z0-9/-]*[A-Z])[A-Z0-9][A-Z0-9/-]{5,}\b/gi, '[REFERENCE]'],
  // Phone numbers: Nigerian (0803 123 4567, +234 803 …) and other long dialling numbers.
  [/(?:\+|\b00)\d[\d\s-]{8,}\d\b|\b0[789][01]\d(?:[\s-]?\d){7}\b/g, '[PHONE]'],
  // Account numbers: ten digits, however spaced.
  [/\b\d(?:[\s-]?\d){9}\b/g, '[ACCOUNT]'],
  // Amounts: with a currency, or a size word ("two million naira", "₦200,000", "50k", "N5000").
  [new RegExp(String.raw`(?:₦|\bn(?=\d)|\bngn\s*)\s*\d[\d,.]*(?:\s?(?:k|m|million|thousand))?\b|\b\d[\d,.]*\s*(?:k|m)\b|\b(?:\d[\d,.]*|${NUM_WORD}(?:[\s-]+${NUM_WORD})*)\s+(?:naira|thousand|million|billion|kobo|dollars?|pounds?|euros?)\b(?:\s+naira)?`, 'giu'), '[AMOUNT]'],
  // Dates: "3 October 2026", "October 3rd", "03/10/2026", "2026-10-03", weekdays, "yesterday".
  [new RegExp(String.raw`\b\d{1,2}(?:st|nd|rd|th)?(?:\s+of)?\s+${MONTH}(?:,?\s+\d{2,4})?\b|\b${MONTH}\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{2,4})?\b|\b\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}\b|\b(?:last|this|next|on)?\s*${DAY}\b|\b(?:yesterday|today|tomorrow|last night|this morning|day before yesterday)\b`, 'gi'), '[DATE]'],
  // An address: a house number and a street word.
  [/\b\d{1,5}[a-z]?,?\s+(?:[\p{L}'’-]+\s+){0,4}(?:street|st|road|rd|avenue|ave|close|crescent|lane|way|drive|estate|layout|bridge|junction|str)\b(?:,\s*[\p{L}'’-]+(?:\s+[\p{L}'’-]+)?(?=\s*(?:,|\.|$|\s+and\b))){0,3}/giu, '[ADDRESS]'],
  // A name said as such: "my name is …", "I am …", "call me …" (up to four words).
  [/\b([Mm]y name is|[Mm]y name's|[Nn]ame is|I am called|[Cc]all me|[Tt]his is|I'm|I’m|I am)\s+((?:(?!(?:and|but|so|i|my|from|calling|here|not|very|a|the|just|sorry|okay|fine|well|worried|happy|sad|angry|confused|going|trying|still|now|done)\b)[\p{Lu}][\p{L}'’-]*\s*){1,4})/gu, '$1 [NAME] '],
  // Anything else with three or more digits.
  [/\b\d(?:[\s,.-]?\d){2,}\b/g, '[NUMBER]'],
]

export type Known = {
  /** The customer's name, as Assisa has it (each part is replaced wherever it appears). */
  names?: readonly string[]
  /** Details Assisa has, with the placeholder each one becomes ([PHONE] for a phone number…). */
  values?: readonly { value: string; as: string }[]
}

/** A customer's sentence (or any text) with every personal value replaced by a placeholder. */
export function deidentify(text: string, known: Known = {}): string {
  let out = redact(digitWords(String(text ?? ''))).text
  // Emails and links first, whole (a name inside one would otherwise split it).
  for (const [re, to] of RULES.slice(0, 3)) out = out.replace(re, to)
  // Then what Assisa already knows, wherever and however it was said.
  for (const { value, as } of known.values ?? []) {
    const v = value.trim()
    if (v.length < 3) continue
    out = out.replace(new RegExp(escape(v).replace(/\s+/g, String.raw`\s*`), 'giu'), as)
  }
  const parts = [...new Set((known.names ?? []).flatMap((n) => n.split(/\s+/)).filter((w) => w.length >= 2))].sort((a, b) => b.length - a.length)
  for (const w of parts) out = out.replace(new RegExp(`(?<![\\p{L}])${escape(w)}(?![\\p{L}])`, 'giu'), '[NAME]')
  for (const [re, to] of RULES) out = out.replace(re, to)
  return out
    .replace(/(\[NAME\]\s*){2,}/g, '[NAME] ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** Does this text hold anything the rules would replace? */
export const holdsPersonal = (text: string) => /\[(?:[A-Z]+|removed[^\]]*)\]/.test(deidentify(String(text ?? '').replace(/[[\]]/g, ' ')))

/** A promise she can't keep, or an outcome she can't know. */
const PROMISE =
  /\b(refund(?:ed|s)?|reimburs\w*|guarantee\w*|promis\w*|definitely|certainly will|surely|for sure|(?:has|have|is|are) been (?:solved|resolved|fixed|reversed|returned|credited)|(?:will|'ll) (?:be )?(?:solved|resolved|fixed|reversed|returned|credited|refunded|get (?:your|it) back)|get your money back|money (?:will|'ll) (?:be )?back|within \d+|in \d+ (?:hours?|days?|minutes?|weeks?))\b/i
/** Something only her workflow may say: that a value was taken. */
const RECORDING = /\b(noted|recorded|saved|i(?:'|’)?ve (?:added|changed|updated|corrected|put|written|taken|filled)|i have (?:added|changed|updated|corrected|noted|filled))\b/i
const SECRET_WORDS = /\b(pin|password|passcode|otp|bvn|nin|cvv|card number|token)\b/i

/**
 * A generated reply, checked before it is shown or voiced (by the browser, and again by the server):
 * tidied, or undefined when it must not be used (then her fixed line is said instead).
 */
export function checkReply(reply: unknown): string | undefined {
  if (typeof reply !== 'string') return undefined
  const r = reply
    .replace(/\s*[—–]\s*|\s+-\s+/g, ', ')
    .replace(/\s+/g, ' ')
    .replace(/^[,\s]+|[,\s]+$/g, '')
    .replace(/,\s*([.?!])/g, '$1')
    .trim()
  if (!r || r.length > 320) return undefined
  // No placeholder leaking, no brackets at all.
  if (/[[\]{}<>]/.test(r) || PLACEHOLDERS.some((p) => r.toUpperCase().includes(p.slice(1, -1)) && /\[|\]/.test(r))) return undefined
  // A small number only (a step, "two minutes" is a promise and caught below): never two digits running.
  if (/\d\s*\d/.test(r) || (r.match(/\d/g) ?? []).length > 2) return undefined
  if (/@|https?:|www\.|\.com\b/i.test(r)) return undefined
  if (PROMISE.test(r) || RECORDING.test(r) || SECRET_WORDS.test(r)) return undefined
  // Nothing the de-identification rules would take out (her own name, and "today", are hers to say).
  if (holdsPersonal(r.replace(/\bAssisa\b/g, 'she').replace(/\b(today|tomorrow|this morning)\b/gi, 'now'))) return undefined
  return r
}
