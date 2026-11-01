// Corrections at any moment, and details stated outright ("my name is …"), like with a person.
// Used by the engine (agent.ts).

import { fieldDef, WORKFLOW } from '../../data/workflow'
import type { FieldDef } from '../../types'
import { nameFrom, norm, ORDER, parseAnswer, sayValue, type Values, type ValueUpdate } from './answers'
import { understand } from './understand'

/** Words that point at each detail when the customer asks for a correction. */
export const FIELD_WORDS: Record<string, RegExp> = {
  customerName: /\bname\b|\bcall(?:ed)? me\b|\bspell/,
  phone: /\bphone\b|\bmobile\b|\bline\b|\bcall me on\b/,
  accountNumber: /\baccount\b/,
  email: /e-?mail|@/,
  address: /(?<!e-?mail )\baddress\b|\bi live\b|\bhouse\b|\bstreet\b/,
  amount: /\bamount\b|naira|₦|\bmoney\b|\d\s*k\b|\bthousand\b|\bmillion\b|\bhundred\b/,
  txnDate: /\bdate\b|\bday\b|yesterday|today|\bweek\b|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\d+\/\d+/,
  channel: /\bwhere\b|\batm\b|\bpos\b|\bapp\b|\bonline\b|\bussd\b|\bchannel\b/,
  resolution: /\bwant\b|\brefund\b|\breverse\b|\binvestigat|\bexplain\b|\bblock\b/,
  complaintType: /what happened|\bcomplaint\b|\btype\b|unrecogni|\btwice\b|not received|no cash/,
  txnRef: /\breference\b|\bsession\b/,
}

/** Keep what the customer affirms, drop what they deny: "Emmanuel, not Manual" → "Emmanuel";
 *  "not 50,000, it's 45,000" → "it's 45,000". */
export function affirmed(text: string): string {
  const kept = text.replace(/\b(?:and\s+)?not\s+[^,.;!?]+/gi, ' ').replace(/\s+/g, ' ').trim()
  return kept.length >= 2 ? kept : text
}

// ── Corrections at any moment ─────────────────────────────────────────
// Like with a person, the customer can cut in at any point: "No, my name is Emmanuel Oyerinde
// Oluwatosin", "sorry, it's Oluwatosin, not Tosin", "it's R, not Y". Assisa fixes that detail and
// carries on where she was.

/** The customer is putting something right ("no…", "sorry…", "I made a mistake", Pidgin "no be so"). */
export const CORRECTING = /^(no|nope|sorry|wait|actually|oops|abeg)\b|\b(mistaken?|wrong|not right|incorrect|i meant|i mean|should be|supposed to be|correct (that|it|this|my)|change (that|it|this|my)|no be so|no be am)\b/

/** Stronger: they clearly say a detail is wrong, even without giving the right one yet. */
export const SAYS_WRONG = /\b(mistaken?|wrong|not right|incorrect|correct (that|it|this|my)|change (that|it|this|my)|fix|no be so|no be am)\b/

/** They now want to give a detail they skipped: "I have an email address", "I'd like to add my email". */
export const OFFERING = /\bi (do |actually |now |also )?(have|get) (an? |my |one\b)|\b(i would|i'd|i want to|i wan|let me|can i|make i) (like to )?(add|give|fill|put|provide|share|enter)\b/

export const WORD = "[\\p{L}\\d][\\p{L}\\d'’-]*"

export const FILLER = /^(no|nope|sorry|wait|it|is|that|this|the|a|an|and|but|oh)$/i

/** "it's Oluwatosin, not Tosin", "R not Y", "not Tosin, Oluwatosin": the right and the wrong part. */
export function swapPair(text: string): { good: string; bad: string } | undefined {
  const t = text.replace(/[“”"]/g, '').replace(/\bthe letter\s+/gi, '')
  const a = t.match(new RegExp(`(?:^|[,.;!?]\\s*|\\s)(?:an?\\s+)?(${WORD})\\s*,?\\s+(?:and\\s+)?not\\s+(?:an?\\s+)?(${WORD})`, 'iu'))
  if (a && !FILLER.test(a[1]) && !FILLER.test(a[2])) return { good: a[1], bad: a[2] }
  const b = t.match(new RegExp(`\\bnot\\s+(?:an?\\s+)?(${WORD})\\s*,?\\s+(?:but\\s+|it'?s\\s+|it is\\s+)?(?:an?\\s+)?(${WORD})`, 'iu'))
  if (b && !FILLER.test(b[1]) && !FILLER.test(b[2])) return { good: b[2], bad: b[1] }
  return undefined
}

export const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export const sameCase = (model: string, word: string) =>
  model === model.toUpperCase() && /\p{L}/u.test(model) ? word.toUpperCase() : model[0] === model[0].toUpperCase() ? word[0].toUpperCase() + word.slice(1).toLowerCase() : word.toLowerCase()

/** Put the right part in place of the wrong one, or nothing if the wrong part isn't in this value. */
export function applySwap(value: string, { good, bad }: { good: string; bad: string }, letters: boolean): string | undefined {
  if (bad.length === 1 && good.length === 1) {
    // A letter: "it's R, not Y" changes that letter (only for the detail just given).
    // If that letter appears more than once, don't guess which one: the caller asks instead.
    if (!letters || (value.match(new RegExp(escapeRe(bad), 'gi')) ?? []).length !== 1) return undefined
    return value.replace(new RegExp(escapeRe(bad), 'i'), (x) => sameCase(x, good))
  }
  const re = new RegExp(`(^|[^\\p{L}\\d])(${escapeRe(bad)})(?=$|[^\\p{L}\\d])`, 'iu')
  if (!re.test(value)) return undefined
  return value.replace(re, (_, pre: string, found: string) => pre + sameCase(found, good))
}

/** The details the customer has given, most recent first. */
export function givenRecently(values: Values, except?: string) {
  return ORDER.filter((k) => k !== except && values[k]?.value && !values[k].skipped).sort((a, b) => (values[b].at ?? 0) - (values[a].at ?? 0))
}

/** `adding`: a detail not given before (or skipped) that they now give. `also`: more details stated
 *  in the same sentence ("my name is …, my phone number is …"). */
export type Correction = { update: ValueUpdate; def: FieldDef; adding?: boolean; also?: Correction[] } | { ask: FieldDef; adding?: boolean }

// ── Details stated outright ───────────────────────────────────────────
// "My name is …", "my phone number is …", "my account number is …" always mean that detail, at
// any point in the chat, whatever was being asked. Like a person, Assisa compares it with what she
// has: different means a correction, missing means a new detail, the same means nothing to change.

export const STATEMENTS: { key: string; re: RegExp; append?: boolean }[] = [
  // "My third name is Oluwatosin": one more part of the name, added to what Assisa has.
  { key: 'customerName', re: /\b(?:my (?:third|middle|other|second|last|family) name|my surname)(?: is|'s| na)\s+/gi, append: true },
  { key: 'customerName', re: /\b(?:my (?:full |real |correct )?name(?: is|'s| na)|na my name be|call me|i am called|i'm called)\s+/gi },
  { key: 'phone', re: /\bmy (?:phone|mobile|phone number|mobile number|line|number) (?:is|na)\s+/gi },
  { key: 'accountNumber', re: /\bmy account(?: number)? (?:is|na)\s+/gi },
  { key: 'email', re: /\bmy e-?mail(?: address)? (?:is|na)\s+/gi },
  { key: 'address', re: /\b(?:my (?:home )?address (?:is|na)|i live (?:at|in))\s+/gi },
]

/** Where the stated value ends: the end of the sentence, ", not …", ", and my …", "and someone…". */
export const CLAUSE_END = /[;!?]|\.(?=\s|$)|,?\s+not\b|,\s*(?:and|but|so|please|my|i|it|they|someone)\b|\s+(?:and|but|so)\s+(?:my|i|the|someone|they|he|she|it|we)\b/i

export type Stated = { def: FieldDef; value: string; start: number; end: number; append?: boolean }

/** Every detail the customer states outright in this message. */
export function statedDetails(text: string): Stated[] {
  const out: Stated[] = []
  for (const { key, re, append } of STATEMENTS) {
    for (const m of text.matchAll(re)) {
      const from = m.index + m[0].length
      const rest = text.slice(from)
      const stop = rest.search(CLAUSE_END)
      const clause = (stop < 0 ? rest : rest.slice(0, stop)).trim()
      const def = fieldDef(key)
      const value = key === 'customerName' ? nameFrom(clause) : parseAnswer(def, clause)
      if (value && !out.some((o) => o.start <= m.index && m.index < o.end)) out.push({ def, value, start: m.index, end: from + (stop < 0 ? rest.length : stop), append })
    }
  }
  return out
}

/** The message without its "my name is …" statements: what's left may still be their story. */
export function withoutStatements(text: string, stated: Stated[]) {
  let out = text
  for (const s of [...stated].sort((a, b) => b.start - a.start)) out = out.slice(0, s.start) + ' ' + out.slice(s.end)
  return out.replace(/^[\s,.;!?-]*(?:\b(?:and|but|so|not)\b[\s,.;!?-]*)*/i, '').replace(/\s+/g, ' ').trim()
}

/** Stated details that change something, as corrections (the first one leads). */
export function statedChanges(values: Values, text: string, current?: string): Correction | undefined {
  const changes: Correction[] = []
  for (const s of statedDetails(text)) {
    if (s.def.key === current || changes.some((c) => 'def' in c && c.def.key === s.def.key)) continue
    const old = values[s.def.key]
    if (s.append) {
      // Add the new part unless the name already has it.
      const have = (old?.value ?? '').toLowerCase().split(/\s+/)
      if (s.value.toLowerCase().split(/\s+/).every((w) => have.includes(w))) continue
      s.value = `${old?.value ?? ''} ${s.value}`.trim()
    }
    if (old?.value && old.value.toLowerCase() === s.value.toLowerCase()) continue
    changes.push({ def: s.def, update: { key: s.def.key, value: { value: s.value, source: 'customer' } }, adding: !old?.value })
  }
  return changes.length ? { ...(changes[0] as Extract<Correction, { update: ValueUpdate }>), also: changes.slice(1) } : undefined
}

/** Words that belong to a complaint about money or an account. */
export const STORY_WORDS = /money|naira|₦|\d|debit|credit|transfer|sent|send|receiv|took|take|deduct|charg|withdr|\batm\b|\bpos\b|card|account|bank|alert|transaction|fraud|scam|stol|steal|missing|fail|revers|refund|paid|\bpay|cash|balance|problem|issue|complain|twice|happen|collect|chop|remove|buy|bought|airtime|app|ussd|wallet|block|hack/i

/** Does this read like the customer explaining what happened (not a name, a greeting, or noise)? */
export function looksLikeStory(text: string): boolean {
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length < 3) return false
  return STORY_WORDS.test(text) || Object.keys(understand(text)).length > 0
}

/** If the customer is correcting an earlier detail (not the one being asked now), what to change. */
export function correctionIn(values: Values, text: string, current?: string): Correction | undefined {
  const t = norm(text)
  const swap = swapPair(text)
  // "My name is …", "my phone number is …": said outright, so compare with what we have.
  // ("My name is Oluwatosin, not Tosin" is a one-word swap inside the name, handled below.)
  const stated = statedChanges(values, text, current)
  if (stated && 'update' in stated && !(swap && stated.update.value.value.toLowerCase() === swap.good.toLowerCase())) return stated
  const correcting = CORRECTING.test(t) || !!swap
  if (!correcting && !OFFERING.test(t)) return undefined
  const change = (def: FieldDef, value: string): Correction => ({ def, update: { key: def.key, value: { value, source: 'customer' } } })
  const said = affirmed(text).replace(/^((no|nope|sorry|wait|actually|oops|abeg|oh)\b[\s,.!]*)+/i, '')

  // 0. A detail they skipped and now want to give: "I have an email address", "you are mistaken,
  //    I'd like to fill in my email". Take it if they said it, otherwise ask for it.
  const skipped = WORKFLOW.fields.find((f) => f.key !== current && values[f.key]?.skipped && FIELD_WORDS[f.key]?.test(t))
  if (skipped) {
    const given = parseAnswer(skipped, said)
    return given ? { ...change(skipped, given), adding: true } : { ask: skipped, adding: true }
  }
  if (!correcting) return undefined

  // 1. A detail they name: "no, my name is Emmanuel Oyerinde Oluwatosin", "the amount was 45,000".
  const named = WORKFLOW.fields.filter((f) => f.key !== current && ORDER.includes(f.key) && FIELD_WORDS[f.key]?.test(t))
  for (const def of named) {
    const old = values[def.key]?.value ?? ''
    if (!old) continue // only details already given can be corrected
    const fresh = (swap && old && applySwap(old, swap, true)) || (def.key === 'customerName' ? nameFrom(said) : parseAnswer(def, said))
    if (fresh && fresh !== old) return change(def, fresh)
  }
  // 2. "It's Oluwatosin, not Tosin": the detail that holds the wrong word, starting with the latest.
  if (swap) {
    const recent = givenRecently(values, current)
    for (const [i, key] of recent.entries()) {
      const fresh = applySwap(values[key].value, swap, i === 0)
      if (fresh && fresh !== values[key].value) return change(fieldDef(key), fresh)
    }
    // A letter that appears more than once in the latest detail: ask for that detail again.
    if (swap.bad.length === 1 && recent[0]) return { ask: fieldDef(recent[0]) }
  }
  // 3. They clearly say a detail is wrong but not what it should be: ask for it.
  if (named.length === 1 && values[named[0].key]?.value && SAYS_WRONG.test(t)) return { ask: named[0] }
  return undefined
}

/** What Assisa says once a detail is changed or added; `more` for the second one in a sentence. */
export function changeLine(def: FieldDef, value: string, adding: boolean, more: boolean) {
  const shown = sayValue(def, value)
  const what = def.key === 'customerName' ? 'your name' : `your ${def.label.toLowerCase()}`
  const tail = shown ? (def.spoken === 'masked' ? `, ${shown}` : `: ${shown}`) : ''
  if (more) return adding ? `I’ve also noted ${what}${tail}.` : `I’ve also corrected ${what}${tail ? (def.spoken === 'masked' ? tail : ` to ${shown}`) : ''}.`
  if (adding) return def.key === 'customerName' ? `Thank you, ${shown}.` : `Thank you. I’ve noted ${what}${tail}.`
  return correctedLine(def, value)
}

/** What Assisa says once a detail is corrected. */
export function correctedLine(def: FieldDef, value: string) {
  const shown = sayValue(def, value)
  if (def.key === 'customerName') return `Sorry about that. I’ve corrected your name to ${shown}.`
  const what = `the ${def.label.toLowerCase()}`
  if (!shown) return `Sorry about that. I’ve corrected ${what}. Please check it on the screen.`
  if (def.spoken === 'masked') return `Sorry about that. I’ve corrected ${what}. It now ends in ${shown.replace(/^ending in /, '')}.`
  return `Sorry about that. I’ve corrected ${what} to ${shown}.`
}
