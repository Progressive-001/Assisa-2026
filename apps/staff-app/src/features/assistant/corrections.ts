// Corrections at any moment, and details stated outright ("my name is …"), like with a person.
// Used by the engine (agent.ts).

import { WORKFLOW } from '../../data/workflow'
import { askOrder, field, isComplaint } from '../../data/forms'
import type { FieldDef, Workflow } from '../../types'
import { nameFrom, norm, parseAnswer, sayValue, type Values, type ValueUpdate } from './answers'
import { date, declines, digitWords, understand } from './understand'
import { distance, mergeName } from '../language/names'
import { lines } from '../language/lines'
import { natural } from './natural'

/** Every line Assisa says. */
const L = lines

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
export const CORRECTING = /^(no|nope|sorry|wait|actually|oops|abeg|i said)\b|\b(mistaken?|wrong|not right|incorrect|i meant|i mean|should be|supposed to be|correct (that|it|this|my)|change (that|it|this|my)|no be so|no be am)\b/

/** Stronger: they clearly say a detail is wrong, even without giving the right one yet. */
export const SAYS_WRONG = /\b(mistaken?|wrong|not right|incorrect|correct (that|it|this|my)|change (that|it|this|my)|fix|no be so|no be am)\b/

/** They now want to give a detail they skipped: "I have an email address", "I'd like to add my email". */
export const OFFERING = /\bi (do |actually |now |also )?(have|get) (an? |my |one\b)|\b(i would|i'd|i want to|i wan|let me|can i|make i) (like to )?(add|give|fill|put|provide|share|enter)\b/

export const WORD = "[\\p{L}\\d][\\p{L}\\d'’-]*"

export const FILLER = /^(no|nope|sorry|wait|it|is|that|this|the|a|an|and|but|oh)$/i

/** A helping verb before "not" ("has not", "did not", "could not"): plain negation. */
const NEGATED_VERB = /\b(has|have|had|did|does|do|will|would|could|can|should|must|might)\s+not\b/gi

/** "it's Oluwatosin, not Tosin", "R not Y", "not Tosin, Oluwatosin": the right and the wrong part. */
export function swapPair(text: string): { good: string; bad: string } | undefined {
  // "He has not received it", "it did not arrive yet": a verb said in the negative is the customer
  // telling what happened, not putting one word in place of another. (It used to be read as "has,
  // not received", and a story with the word "mobile" in it was answered with "What's the correct
  // phone number?".)
  const t = text.replace(/[“”"]/g, '').replace(/\bthe letter\s+/gi, '').replace(NEGATED_VERB, '$1 ')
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
export function applySwap(value: string, { good, bad }: { good: string; bad: string }, letters: boolean, near = false): string | undefined {
  if (bad.length === 1 && good.length === 1) {
    // A letter: "it's R, not Y" changes that letter (only for the detail just given).
    // If that letter appears more than once, don't guess which one: the caller asks instead.
    if (!letters || (value.match(new RegExp(escapeRe(bad), 'gi')) ?? []).length !== 1) return undefined
    return value.replace(new RegExp(escapeRe(bad), 'i'), (x) => sameCase(x, good))
  }
  const re = new RegExp(`(^|[^\\p{L}\\d])(${escapeRe(bad)})(?=$|[^\\p{L}\\d])`, 'iu')
  if (re.test(value)) return value.replace(re, (_, pre: string, found: string) => pre + sameCase(found, good))
  // Said slightly differently from how it's written ("Olumoro" for "Olomoro" on the screen): the one
  // word in the value that is a letter or so away from it.
  if (!near || bad.length < 4 || !/^\p{L}+$/u.test(bad)) return undefined
  const close = (value.match(/\p{L}+/gu) ?? []).filter((w) => distance(w.toLowerCase(), bad.toLowerCase()) <= (bad.length >= 8 ? 2 : 1))
  if (new Set(close.map((w) => w.toLowerCase())).size !== 1) return undefined
  return applySwap(value, { good, bad: close[0] }, letters)
}

/** "Remove the word Number", "take out 'Close'": the word to drop from a detail. */
export function removedWord(text: string): string | undefined {
  return text.match(/\b(?:remove|take out|take away|delete|drop)\s+(?:the\s+word\s+|that\s+(?:word\s+)?|the\s+)?[“"']?(\p{L}{2,})/iu)?.[1]
}

/** The value without that word (and the space or comma it leaves), or nothing if it isn't there once. */
export function withoutWord(value: string, word: string): string | undefined {
  const re = new RegExp(`(^|[^\\p{L}\\d])${escapeRe(word)}(?=$|[^\\p{L}\\d])`, 'giu')
  if ((value.match(re) ?? []).length !== 1) return undefined
  const left = value.replace(re, '$1').replace(/\s{2,}/g, ' ').replace(/^[\s,]+|\s+(?=,)/g, '').trim()
  return left && left !== value ? left : undefined
}

/** The details the customer has given, most recent first. */
export function givenRecently(values: Values, except?: string, form: Workflow = WORKFLOW) {
  return askOrder(form).filter((k) => k !== except && values[k]?.value && !values[k].skipped).sort((a, b) => (values[b].at ?? 0) - (values[a].at ?? 0))
}

/** `adding`: a detail not given before (or skipped) that they now give. `also`: more details stated
 *  in the same sentence ("my name is …, my phone number is …"). */
export type Correction =
  | {
      update: ValueUpdate
      def: FieldDef
      adding?: boolean
      also?: Correction[]
      /** A detail also said to be wrong, with no new value yet: ask for it next. */
      then?: FieldDef
      /** A change to a verified detail, held for the staff member instead of applied. */
      held?: { def: FieldDef; said?: string }
    }
  | { ask: FieldDef; adding?: boolean }
  | { held: { def: FieldDef; said?: string }; then?: FieldDef }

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

/** Which part of the name a statement named ("my surname", "my middle name"): the part it puts
 *  right, in place of the part it sounds like. */
export type NamePart = 'first' | 'middle' | 'surname'

export type Stated = { def: FieldDef; value: string; start: number; end: number; append?: boolean; part?: NamePart }

/** Every detail the customer states outright in this message. */
export function statedDetails(text: string, form: Workflow = WORKFLOW): Stated[] {
  const out: Stated[] = []
  for (const { key, re, append } of STATEMENTS) {
    const def = field(form, key)
    if (!def) continue // not a detail on this form
    for (const m of text.matchAll(re)) {
      const from = m.index + m[0].length
      const rest = text.slice(from)
      const stop = rest.search(CLAUSE_END)
      const clause = (stop < 0 ? rest : rest.slice(0, stop)).trim()
      const value = key === 'customerName' ? nameFrom(clause) : parseAnswer(def, clause)
      const said = m[0].toLowerCase()
      const part: NamePart | undefined = !append ? undefined : /surname|last|family/.test(said) ? 'surname' : /first/.test(said) ? 'first' : 'middle'
      if (value && !out.some((o) => o.start <= m.index && m.index < o.end)) out.push({ def, value, start: m.index, end: from + (stop < 0 ? rest.length : stop), append, part })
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
export function statedChanges(values: Values, text: string, current?: string, form: Workflow = WORKFLOW): Correction | undefined {
  const changes: Correction[] = []
  for (const s of statedDetails(text, form)) {
    if (s.def.key === current || changes.some((c) => 'def' in c && c.def.key === s.def.key)) continue
    const old = values[s.def.key]
    if (s.append) {
      // The part named ("my surname is …") puts that part right, in place of the part it sounds
      // like: "Adaeze Okafor" + "my surname is Nwosu" → "Adaeze Nwosu", never "… Okafor Nwosu".
      const have = (old?.value ?? '').toLowerCase().split(/\s+/)
      if (s.value.toLowerCase().split(/\s+/).every((w) => have.includes(w))) continue
      // A middle or other name is one more part of the name, at the end ("Oyerinde Emmanuel" +
      // "my third name is Oluwatosin"): the first and the surname stay as they are.
      const merged =
        old?.value && s.part === 'middle' ? [...old.value.split(/\s+/), s.value].join(' ')
        : old?.value && s.part ? mergeName(old.value, { words: [], spelled: [], [s.part]: s.value })
        : undefined
      if (!merged) s.value = `${old?.value ?? ''} ${s.value}`.trim()
      else if (merged.toLowerCase() === old.value!.toLowerCase()) continue
      else s.value = merged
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

// ── Finding the detail being corrected ────────────────────────────────
// A correction can come at any point, for any detail, several at once, while Assisa asks about
// something else. Each detail the customer names gets its own part of the message, and the new
// value is read from that part. If no detail is named and none can be told from the value, the
// caller asks which detail; it never guesses.

/** Plain ways of naming each detail ("my phone number", "the email", "the amount"). Narrower than
 *  FIELD_WORDS, so an ordinary answer ("money left my account") isn't taken as naming a detail. */
export const MENTION: Record<string, RegExp> = {
  customerName: /\b(?:full |first |last |middle |third |sur)?name\b/gi,
  phone: /\b(?:phone|mobile)(?: number)?\b/gi,
  accountNumber: /\baccount (?:number|no\.?)(?=\W|$)/gi,
  email: /\be-?mail(?: address)?\b/gi,
  address: /(?<!e-?mail )\b(?:home )?address\b/gi,
  amount: /\bamount\b/gi,
  txnDate: /\b(?:the )?date\b|\bthe day\b/gi,
  txnType: /\b(?:type of (?:the )?transaction|transaction type)\b/gi,
  channel: /\bchannel\b|\bwhere it happened\b/gi,
  txnRef: /\breference\b|\bsession id\b/gi,
  complaintType: /\bwhat happened\b|\bcomplaint type\b/gi,
  resolution: /\bwhat i want\b|\bwhat the customer wants\b|\bresolution\b/gi,
}
/** On a form other than the complaint, a detail with no special words is named by its label:
 *  "the occupation", "my date of birth". */
export const labelPattern = (label: string, flags = 'giu') =>
  new RegExp(`(?<![\\p{L}\\d])${escapeRe(label.trim().toLowerCase()).replace(/\s+/g, '\\s+')}(?![\\p{L}\\d])`, flags)

/** How the customer names this detail on this form. */
export function mentionOf(def: FieldDef, form: Workflow): RegExp | undefined {
  return MENTION[def.key] ?? (isComplaint(form) ? undefined : labelPattern(def.label))
}

/** "The name is correct": that detail is fine, not being corrected. */
const FINE = /\b(?:is|are|was)\s+(?:all\s+)?(?:correct|right|fine|ok(?:ay)?|good)\b|\bnothing wrong\b/i

type Mention = { def: FieldDef; at: number; end: number; part: string }

/** The details named in the message, each with its own part of it, in order. */
export function mentionsIn(text: string, except?: string, form: Workflow = WORKFLOW): Mention[] {
  const found: { def: FieldDef; at: number }[] = []
  for (const key of askOrder(form)) {
    const def = field(form, key)!
    const re = mentionOf(def, form)
    if (key === except || !re) continue
    for (const m of text.matchAll(re)) found.push({ def, at: m.index })
  }
  found.sort((a, b) => a.at - b.at)
  // One mention per detail (the first), each running to the next detail named.
  const firsts = found.filter((f, i) => found.findIndex((g) => g.def.key === f.def.key) === i)
  return firsts.map((f, i) => {
    const end = firsts[i + 1]?.at ?? text.length
    return { def: f.def, at: f.at, end, part: text.slice(f.at, end) }
  })
}

/** The part of the message before it starts talking about other details: the answer to the
 *  question being asked ("123 Main Street. Also, my phone number is wrong." → "123 Main Street."). */
export function answerPart(text: string, current: string, form: Workflow = WORKFLOW): string {
  const first = mentionsIn(text, current, form)[0]
  if (!first) return text
  const before = text.slice(0, first.at)
  const cut = Math.max(before.search(/[.;!?][^.;!?]*$/), before.search(/,\s*(?:and|but|also|plus)\b[^,]*$/i))
  return (cut >= 0 ? before.slice(0, cut + 1) : '').replace(/[\s,;]+(?:and|but|also|plus)?[\s,;]*$/i, '').trim()
}

const DIGIT_GAPS = /(\d)\s+(?=\d)/g
/** "not five four, it is four four" → { bad: "54", good: "44" }: digits put right inside a number. */
export function digitSwap(text: string): { good: string; bad: string } | undefined {
  const t = digitWords(text).replace(DIGIT_GAPS, '$1')
  const m = t.match(/\bnot\s+(\d{2,6})(?![\d,])\s*[,.;]?\s*(?:it(?:'|’)?s|it is|it was|but|rather|it should be)?\s*(\d{2,6})(?![\d,])/i)
  return m && m[1].length === m[2].length && m[1] !== m[2] ? { bad: m[1], good: m[2] } : undefined
}

/** The new value for one detail, from its own part of the message. */
function valueFrom(def: FieldDef, part: string, old?: string): string | undefined {
  // "It should end in 5044": the end of a number put right.
  if ((def.kind === 'phone' || def.kind === 'account') && old) {
    const end = digitWords(part).replace(DIGIT_GAPS, '$1').match(/\bend(?:s|ing)?\s+(?:in|with)\s+(\d{2,6})\b/i)?.[1]
    if (end) {
      const digits = old.replace(/\D/g, '')
      return parseAnswer(def, digits.slice(0, digits.length - end.length) + end)
    }
  }
  const after = part.match(/\b(?:should be|should read|it(?:'|’)?s|it is|it was|is now|change (?:it|that) to|to be)\s+(?!wrong|incorrect|not right|correct|right|fine)(.+)$/i)?.[1]
  const said = (s: string) => affirmed(s).replace(/^((no|nope|sorry|wait|actually|oops|abeg|oh)\b[\s,.!]*)+/i, '')
  // A plain written detail ("the occupation should be Teacher"): never the label itself.
  const plain = (def.kind === 'text' || def.kind === 'longtext') && def.key !== 'customerName'
  const rest = plain ? part.replace(labelPattern(def.label), ' ').replace(/^[\s,:-]*(?:(?:is|was|na)\b)?[\s,:-]*/i, '').trim() : part
  if (plain && !after && !rest) return undefined
  for (const candidate of [after && said(after), said(rest)]) {
    if (!candidate) continue
    const value = def.key === 'customerName' ? nameFrom(candidate) : parseAnswer(def, candidate)
    if (value) return value
  }
  return undefined
}

type Opts = {
  /** Every message is a correction (after "something is wrong" at the read-back). */
  assume?: boolean
  /** The request's form (the complaint form if not given). */
  form?: Workflow
}

/** If the customer is correcting details (any, not only the one asked now), what to change. */
export function correctionIn(values: Values, text: string, current?: string, opts: Opts = {}): Correction | undefined {
  const form = opts.form ?? WORKFLOW
  const def = (key: string) => field(form, key)!
  const t = norm(text)
  const swap = swapPair(text)
  const digits = digitSwap(text)
  // "My name is …", "my phone number is …": said outright, so compare with what we have.
  // ("My name is Oluwatosin, not Tosin" is a one-word swap inside the name, handled below.)
  const stated = statedChanges(values, text, current, form)
  if (stated && 'update' in stated && !(swap && stated.update.value.value.toLowerCase() === swap.good.toLowerCase())) return stated
  const remove = removedWord(text)
  const correcting = opts.assume || CORRECTING.test(t) || !!swap || !!digits || !!remove
  if (!correcting && !OFFERING.test(t)) return undefined
  const change = (def: FieldDef, value: string, adding = false) => ({ def, update: { key: def.key, value: { value, source: 'customer' as const } }, adding })
  const said = affirmed(text).replace(/^((no|nope|sorry|wait|actually|oops|abeg|oh)\b[\s,.!]*)+/i, '')

  // 0. A detail they skipped and now want to give: "I have an email address", "you are mistaken,
  //    I'd like to fill in my email". Take it if they said it, otherwise ask for it.
  const named = (f: FieldDef) => (FIELD_WORDS[f.key] ?? (isComplaint(form) ? undefined : labelPattern(f.label, 'iu')))?.test(t)
  const skipped = form.fields.find((f) => f.key !== current && values[f.key]?.skipped && named(f))
  if (skipped) {
    const given = parseAnswer(skipped, said)
    return given ? change(skipped, given, true) : { ask: skipped, adding: true }
  }
  if (!correcting) return undefined

  // 1. The details they name, each read from its own part: "my phone number is wrong. It should
  //    end in 5044, and the email should be …". A detail said to be fine is left alone.
  const updates: ReturnType<typeof change>[] = []
  const asks: FieldDef[] = []
  for (const m of mentionsIn(text, current, form)) {
    if (FINE.test(m.part) && !SAYS_WRONG.test(m.part)) continue
    const old = values[m.def.key]?.value
    const fresh = (swap && old && applySwap(old, swap, true)) || valueFrom(m.def, m.part, old)
    if (fresh && fresh !== old) updates.push(change(m.def, fresh, !old))
    else if (!fresh) asks.push(m.def)
  }
  if (updates.length) return { ...updates[0], also: updates.slice(1), then: asks[0] }
  if (asks.length) return { ask: asks[0] }

  // 2. No detail named. Digits put right inside a number: "not five four, it is four four".
  const recent = givenRecently(values, current, form)
  if (digits) {
    for (const key of recent) {
      const d = def(key)
      if (!['phone', 'account', 'reference'].includes(d.kind)) continue
      const now = values[key].value.replace(/\W/g, '')
      if (now.split(digits.bad).length !== 2) continue
      const fresh = parseAnswer(d, now.replace(digits.bad, digits.good))
      if (fresh && fresh !== values[key].value) return change(d, fresh)
    }
  }
  // 3. "It's Oluwatosin, not Tosin", "remove the word Number": the detail that holds the wrong
  //    word, starting with the latest. Both can come in one message, for the same detail.
  //    The word as written comes first; one said a letter or so differently only after that.
  const swapped = (near: boolean) => {
    for (const [i, key] of recent.entries()) {
      const was = values[key].value
      const fresh = swap && applySwap((remove && withoutWord(was, remove)) || was, swap, i === 0, near)
      if (fresh && fresh !== was) return change(def(key), fresh)
    }
  }
  const removed = () => {
    for (const key of recent) {
      const fresh = remove && withoutWord(values[key].value, remove)
      if (fresh) return change(def(key), fresh)
    }
  }
  const put = (swap && (swapped(false) ?? swapped(true))) || removed()
  if (put) return put
  if (swap) {
    // A letter that appears more than once in the latest detail: ask for that detail again.
    if (swap.bad.length === 1 && recent[0]) return { ask: def(recent[0]) }
  }
  // 4. "Sorry, 150,000": a value only one detail already given can hold, when it isn't the answer
  //    to the question being asked.
  const asked = current ? field(form, current) : undefined
  if (asked && parseAnswer(asked, text)) return undefined
  // Only with real digits (or an email): "I don't have one" is not an amount of ₦1.
  // A day said in words counts too: "I said last week Wednesday, not yesterday".
  if (declines(text) || !(/\d|@/.test(said) || date(said))) return undefined
  const kinds = ['money', 'date', 'phone', 'email', 'account']
  const fits = recent
    .map(def)
    .filter((d) => kinds.includes(d.kind))
    .map((d) => ({ def: d, value: parseAnswer(d, said) }))
    .filter((f): f is { def: FieldDef; value: string } => !!f.value && f.value !== values[f.def.key].value)
  if (fits.length === 1) return change(fits[0].def, fits[0].value)
  return undefined
}

/** What Assisa says after one or more corrections: "Got it. I’ve corrected your phone number and
 *  email address." for several, the detail and its new value for one. */
export function correctionLines(all: { def: FieldDef; update: ValueUpdate; adding?: boolean }[]): string {
  if (all.length > 1 && all.every((c) => !c.adding)) {
    const what = all.map((c) => (c.def.key === 'customerName' ? L.nameLabel : c.def.label.toLowerCase()))
    return L.correctedSeveral({ labels: L.series({ items: what }) })
  }
  return all.map((c, i) => changeLine(c.def, c.update.value.value, !!c.adding, i > 0)).join(' ')
}

/** Asking for a detail the customer says is wrong, or wants to give now. */
export function askLine(def: FieldDef, adding: boolean): string {
  const label = def.key === 'customerName' ? L.nameLabel : def.label.toLowerCase()
  return adding ? L.askYour({ label }) : L.askCorrect({ label })
}

/** What Assisa says once a detail is changed or added; `more` for the second one in a sentence. */
export function changeLine(def: FieldDef, value: string, adding: boolean, more: boolean) {
  const shown = sayValue(def, value)
  const what = L.yourDetail({ label: def.key === 'customerName' ? L.nameLabel : def.label.toLowerCase() })
  const masked = def.spoken === 'masked'
  if (more) return adding ? L.alsoNoted({ what, shown, masked }) : L.alsoCorrected({ what, shown, masked })
  if (adding) return def.key === 'customerName' ? L.thankYouName({ name: shown }) : L.notedYour({ what, shown, masked })
  return correctedLine(def, value)
}

/** What Assisa says once a detail is corrected. */
export function correctedLine(def: FieldDef, value: string) {
  const shown = sayValue(def, value)
  // How she opens it varies ("Of course.", "Got it."): never a filler on a corrected value.
  const opener = natural('corrected')
  if (def.key === 'customerName') return L.correctedName({ opener, name: shown })
  const label = def.label.toLowerCase()
  if (!shown) return L.correctedThe({ opener, label })
  if (def.spoken === 'masked') return L.correctedTheEndsIn({ opener, label, digits: shown.replace(/\D/g, '') })
  return L.correctedTheTo({ opener, label, value: shown })
}
