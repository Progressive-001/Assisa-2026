// Reading one answer: amounts, days, names, phone and account numbers, choices, yes or no. Also how
// a detail is said aloud (the workflow's read-back policy). Used by the engine (agent.ts).

import { WORKFLOW } from '../../data/workflow'
import type { AssistedRequest, FieldDef, FieldValue } from '../../types'
import { display } from '../request/fields'
import { accountIn, addressIn, amountIn, date, declines, emailIn, nameIn, phoneIn, referenceIn } from './understand'
import { lines } from '../language/lines'
import { blessingGiven, helloThere, kindWords } from './offTopic'

/** Every line Assisa says. */
const L = lines

export type ValueUpdate = { key: string; value: Omit<FieldValue, 'at' | 'by'> }

export type Values = AssistedRequest['values']

/** The details the assistant asks for after the customer's story, in the workflow's order (the
 *  customer's own account, a long text, comes from the story itself). */
export const ORDER = WORKFLOW.fields.filter((f) => f.kind !== 'longtext').map((f) => f.key)

export const norm = (text: string) => text.toLowerCase().replace(/[’‘]/g, "'").trim()

// ── Manners ───────────────────────────────────────────────────────────

/** A detail as Assisa says it, following the workflow's read-back policy (`spoken`): in full,
 *  "ending in 4302", or nothing (it stays on screen only). */
/** A detail's three forms, kept apart: the exact value (what is submitted), what the customer's
 *  screen shows in the read-back, and what Assisa says aloud. Masking never touches the value. */
export function present(def: FieldDef, value: string): { value: string; display: string; speak?: string } {
  const full = display(def, { value, source: 'customer', at: 0 })
  return { value, display: def.shown === 'masked' ? masked(def, value, full) : full, speak: sayValue(def, value) }
}

function masked(def: FieldDef, value: string, full: string): string {
  const digits = value.replace(/\D/g, '')
  // A BVN or a NIN: all but its last four digits are hidden, wherever it is shown.
  if (/\b(?:bvn|nin)\b|bank verification|national identi/i.test(def.label)) return `${'•'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`
  if (def.kind === 'account') return `••••••${digits.slice(-4)}`
  if (def.kind === 'phone') return `••••${digits.slice(-4)}`
  if (def.kind === 'email' && value.includes('@')) {
    const [local, domain] = value.split('@')
    const keep = Math.max(1, local.length - 4)
    return `${local.slice(0, keep)}${'•'.repeat(local.length - keep)}@${domain}`
  }
  if (def.kind === 'address') {
    // The area and town, never the house and street: the first part is always behind the dots. (A
    // two-part address, "12 Allen Avenue, Ikeja", used to be shown whole after them.)
    const area = value.split(',').map((p) => p.trim()).filter(Boolean).slice(1).slice(-2)
    return area.length ? `•••, ${area.join(', ')}` : '•••'
  }
  return full
}

/** An email spelled out for the voice, so someone who can't read the screen can check it by ear:
 *  "ade.221@gmail.com" → "A, D, E, dot, 2, 2, 1, at gmail dot com". The part before the @ letter
 *  by letter (that's where mistakes hide); the provider as words. */
export function spellEmail(email: string): string {
  const [local, domain] = email.toLowerCase().split('@')
  const MARKS: Record<string, string> = { '.': 'dot', _: 'underscore', '-': 'dash', '+': 'plus' }
  const letters = [...(local ?? '')].map((c) => MARKS[c] ?? c.toUpperCase()).join(', ')
  return domain ? `${letters}, at ${domain.split('.').join(' dot ')}` : letters
}

export function sayValue(def: FieldDef, value: string): string | undefined {
  if (def.spoken === 'omit') return undefined
  if (def.spoken === 'masked') return L.endingIn({ digits: value.replace(/\D/g, '').slice(-4) })
  const shown = display(def, { value, source: 'customer', at: 0 })
  return def.kind === 'choice' ? toCustomer(shown) : shown
}

/** An option written in the customer's own words, said from Assisa's side: "Block my card and
 *  investigate" → "Block your card and investigate". (Values are English in every language.) */
export function toCustomer(text: string): string {
  const YOURS: Record<string, string> = { my: 'your', mine: 'yours', myself: 'yourself', me: 'you' }
  return text.replace(/\b(my|mine|myself|me)\b/gi, (w) => {
    const to = YOURS[w.toLowerCase()]
    return w[0] === w[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to
  })
}

export const OPTION_WORDS: Record<string, RegExp> = {
  'Unrecognised debit': /unrecogni[sz]|don'?t recogni[sz]e|unauthori[sz]|didn'?t (authori[sz]e|make|do)|not me|strange|unknown|fraud/,
  'Debited twice': /twice|two times|double/,
  'Transfer not received': /transfer|not received|didn'?t (receive|arrive|get)|never (received|arrived|got)/,
  'ATM debited, no cash': /\batm\b|no cash|didn'?t (pay|dispense)/,
  'Someone tricked me (scam)': /scam|fraudster|con ?man|419|phish|trick|pretend|one ?chance|\bcalled me\b|\btexted me\b|gave (them|him|her) (my )?(pin|otp|password|code)/,
  'Something else': /something else|\bother\b|none of (these|them)/,
  ATM: /\batm\b|cash machine/,
  'POS terminal': /\bpos\b|shop|store|terminal|card machine|supermarket/,
  'Mobile app': /\bapp\b|mobile banking|phone app/,
  'Internet banking': /online|internet|website|\bweb\b/,
  Branch: /\bbranch\b|banking hall|\bcounter\b/,
  Transfer: /transfer|\bsent\b|send money/,
  'Card payment': /\bpos\b|card payment|paid with (my )?card/,
  'ATM withdrawal': /\batm\b.*\b(withdraw|cash)\b|withdraw/,
  'Bill or airtime payment': /airtime|\bdata\b|\bbill\b|dstv|gotv|electricity|recharge/,
  USSD: /ussd|\bcode\b|\*\d+#/,
  'Not sure': /not sure|don'?t know|no idea|unsure|can'?t remember/,
  'Refund or reverse it': /refund|reverse|reversal|money back|return|give me (back )?my money|make (dem|una|you) (return|give me|send back)/,
  'Investigate and explain': /investigat|explain|find out|look into|check (it|what)/,
  'Block my card and investigate': /block|freeze|cancel (the|my) card|stop (the|my) card/,
}

export function matchOption(def: FieldDef, text: string): string | undefined {
  const t = norm(text)
  const options = def.options ?? []
  const exact = options.find((o) => norm(o) === t) ?? options.find((o) => OPTION_WORDS[o]?.test(t))
  if (exact || options.some((o) => OPTION_WORDS[o])) return exact
  // A form's own options (no word lists of their own): the one option named in what was said,
  // "Mastercard, please" → "Mastercard". Two named is not an answer.
  const named = options.filter((o) => new RegExp(`(^|[^\\p{L}\\d])${norm(o).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\d])`, 'u').test(t))
  if (named.length === 1) return named[0]
  if (named.length > 1) return undefined
  // The same option put as people say it: a printed "₦500k – ₦1.5M" heard as "500k to 1.5M", or
  // "Parents" as "my parents". Only one such match; two is still not an answer.
  const loose = options.filter((o) => sameWords(o, t))
  return loose.length === 1 ? loose[0] : undefined
}

/** An option as people say it: its words and figures, in any punctuation, comparison or small
 *  joining word ("to", "and", "between", "-", "–", "₦"), and in the order printed. A word of the
 *  option has to be said; nothing said may be left over but those joining words. So "500k to 1.5M"
 *  is "₦500k – ₦1.5M", and "500k" alone is not (it is no way to choose between two bands). */
export function sameWords(option: string, said: string): boolean {
  const FILLER = new Set(['to', 'and', 'between', 'or', 'from', 'up', 'about', 'around', 'naira', 'the', 'a', 'an', 'my', 'of', 'please', 'thanks', 'thank', 'you', 'kindly'])
  const tokens = (s: string) => s.replace(/[₦,]/g, ' ').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const want = tokens(norm(option))
  const said_ = tokens(norm(said)).filter((w) => !FILLER.has(w))
  if (!want.length || !said_.length) return false
  let at = 0
  for (const w of want) {
    while (at < said_.length && said_[at] !== w) at++
    if (at === said_.length) return false
    at++
  }
  return at === said_.length
}

export function yesNo(text: string): 'yes' | 'no' | undefined {
  const t = norm(text)
  // Also Nigerian Pidgin: "no be so", "e no correct" / "na so", "e correct", "yes o", "oya".
  if (/^(no|nope|nah)\b|\b(not (right|correct)|wrong|incorrect|that'?s not|no be so|no be am|e no (correct|right|fine|okay|ok))\b/.test(t)) return 'no'
  // A question or a doubt is not a yes, whatever words are in it: "Is that right?", "I'm not sure".
  if (ASKS.test(t) || DOUBTS.test(t)) return undefined
  if (/\b(yes|yeah|yep|yup|correct|right|exactly|sure|ok|okay|that'?s it|true|confirm|na so|na am|na (im|him)|e (dey )?correct|e (dey )?(fine|okay|ok)|everything (dey )?(correct|fine)|yes o|oya)\b/.test(t)) return 'yes'
  return undefined
}

// ── The final yes ─────────────────────────────────────────────────────
// "Is everything correct?" is the customer's signature on the form, so only a plain yes counts.
// "Okay", "right", "sure" and "correct" turn up in doubt ("I'm not sure"), in questions ("Is that
// right?"), in a "not" ("that's not correct") and in front of a correction ("Okay, change the
// amount to 5000"): none of those is a yes. Asking once more costs a moment; a form confirmed by
// accident carries the wrong details to the bank.

/** A question: it has a question mark, or starts the way one does (speech often comes without the
 *  mark): "Is that right", "Are you sure", "What happens next", Pidgin "Abi e correct", "Wetin…". */
const ASKS =
  /\?|(?:^|[.,;!]\s*)(?:(?:is|are|was|were)\s+(?:that|it|this|these|those|everything|all|the|my|your|you|there)|(?:do|does|did|can|could|should|would|will|shall|may|have|has)\s+(?:i|you|we|it|that|this|they|the|my)|what|which|why|how|who|where|when|wetin|abi|shey|shebi)\b/

/** Doubt, or asking for a moment: "I'm not sure", "I think so", "maybe", "wait", "let me check",
 *  Pidgin "I no sure", "e be like say…". */
const DOUBTS =
  /\b(?:not (?:so |too |very |really |quite |that |yet )?(?:sure|certain)|unsure|uncertain|i think|i guess|i suppose|i believe|maybe|perhaps|probably|possibly|might|(?:don'?t|do not) (?:really )?know|dunno|no idea|can'?t (?:tell|remember|say)|wait|hold on|hang on|(?:one|just a) (?:moment|minute|second|sec)|let me (?:check|see|look|think|confirm|read)|make i (?:check|see|look|think|read)|not yet|i no (?:too |really |even )?(?:sure|know|sabi)|e be like|e fit be|i dey think)\b/

/** Wanting something changed: "change the amount", "make it 5000", "but…", "actually…", "it should be…". */
const CHANGES =
  /\b(?:change|update|edit|fix|replace|remove|delete|add|correct (?:the|my|that|it|this|am)|make (?:it|that|am)|put|should (?:be|read)|supposed to be|instead|actually|except|apart from|but|however|though|rather|i meant?|i said)\b/

/** A "no" that says nothing is wrong: "no problem", "no wahala", "nothing to change". */
const HARMLESS_NO = /\b(?:no (?:problem|wahala|qualms|issues?|worries|changes?|more|other|need)|nothing (?:else|more|wrong|to (?:change|correct|add|fix))|not at all)\b/g

/** Any other "no", "not", "n't", "wrong"…: "it isn't correct", "nothing is correct", "not okay". */
const NEGATES = /\b(?:no|not|nope|nah|never|none|nothing|neither|nor|cannot|wrong|incorrect|mistaken?|error|dont|doesnt|didnt|isnt|wasnt|arent|cant|wont)\b|n't\b/

/** They want something changed (whether or not they said what). */
export const wantsChange = (text: string): boolean => CHANGES.test(norm(text))

/** They doubt it, or want a moment. */
export const doubts = (text: string): boolean => DOUBTS.test(norm(text))

/** Something in the reply says it is not a plain yes: a change, a question, doubt, or a "not". */
export function hedged(text: string): boolean {
  const t = norm(text)
  return CHANGES.test(t) || ASKS.test(t) || DOUBTS.test(t) || NEGATES.test(t.replace(HARMLESS_NO, ' '))
}

/** A plain yes to the read-back, English or Pidgin: "Yes", "Yes, that's correct", "Na so", "E correct".
 *  Never doubt, a question, a "not" or a correction. */
export function plainYes(text: string): boolean {
  return yesNo(text) === 'yes' && !hedged(text)
}

export const NOT_A_NAME = /^(hi|hello|hey|yes|no|ok|okay|good (morning|afternoon|evening)|thank you|thanks|speak|type)$/i

/** Sounds people make while getting a name out, or instead of one. Never a name: a customer who
 *  says "erm" on the way to "Nwaeze" must not introduce themselves as Erm. */
const HESITATION = /^(?:er+|erm+|uh+|um+|hm+|mm+|ah+|oh+|eh+|huh|pardon|sorry|excuse me|beg pardon|abeg|i (?:no )?hear|what|wetin)$/i

/** Just waiting, or asking to hear it again: not a name, and not a failure either. */
export const isStall = (text: string): boolean => {
  const t = text.toLowerCase().replace(/[^\p{L}\s']+/gu, ' ').split(/\s+/).filter(Boolean).join(' ')
  return !t || HESITATION.test(t)
}


/** Words that describe a name rather than being one: "my name is wrong" must not become "Wrong". */
export const NAME_TALK = /^(name|my|the|is|it|wrong|incorrect|correct|not|please|change|fix|check|spelt|spelled|misspelt|misspelled|to|be|should|actually)$/i

/** The little words of a sentence, never part of a person's name: "Sorry, would you like to…" (Assisa's
 *  own voice heard back) or "I love you" is not a name. Names that are also English words (Blessing,
 *  Favour, Goodluck, Mercy, Precious, Sunday, Hope, May, Abi, Don) are not here, so they are kept —
 *  nor are the given names that are ordinary English words too (Love Adeyemi, Kiss Daniel, Marry
 *  Johnson): the words around them are what give a sentence away, and "I love you" is still caught
 *  by "i" and "you". */
const SENTENCE_WORDS = new Set([
  // People and things: "I", "you", "it"…
  'i', "i'm", 'im', 'me', 'you', 'your', "you're", 'yours', 'we', 'us', 'our', 'they', 'them', 'their', 'he', 'him', 'his', 'she', 'her', 'it', "it's", 'its',
  // Verbs that hold a sentence together
  'is', 'are', 'was', 'were', 'am', 'be', 'been', 'being', 'do', 'does', 'did', "don't", 'dont', "didn't", 'have', 'has', 'had', 'will', 'would', 'could', 'should', 'can', "can't", 'shall', 'might', 'must',
  'like', 'want', 'need', 'know', 'think', 'mean', 'say', 'said', 'tell', 'talk', 'speak', 'type', 'help', 'go', 'come', 'get', 'give', 'make', 'see', 'hear', 'sex',
  // Asking, greeting, manners
  'what', 'which', 'why', 'how', 'where', 'when', 'who', 'please', 'sorry', 'thank', 'thanks', 'hello', 'hi', 'hey', 'okay', 'ok', 'yes', 'no', 'not',
  // Joining words
  'the', 'a', 'an', 'to', 'of', 'for', 'with', 'about', 'this', 'that', 'these', 'those', 'there', 'here', 'just', 'so', 'very', 'really', 'again', 'also', 'but', 'or', 'if', 'because',
  // Nigerian Pidgin
  'dey', 'wey', 'wetin', 'abeg', 'na', 'wan', 'fit', 'dem', 'sha', 'sef', 'oya', 'comot', 'wahala',
  // The bank's things, and what they do to people: "My ATM swallowed my card" is a story, not a
  // name — without these she introduced the customer as "Atm Swallowed Card".
  'atm', 'card', 'cash', 'pos', 'account', 'transfer', 'debit', 'credit', 'charge', 'charged',
  'swallow', 'swallowed', 'stuck', 'lost', 'declined', 'failed', 'reversed', 'refund',
  'bank', 'branch', 'money', 'naira', 'app', 'phone', 'network', 'transaction', 'payment', 'balance',
  'opening', 'open', 'apply', 'application', 'complaint', 'complain', 'problem', 'issue', 'error',
  'wrong', 'twice', 'times', 'double', 'deducted', 'removed', 'taken', 'disappeared', 'missing',
])

/** A sentence or a phrase, not a person's name: it has a sentence's little words, or is far too long. */
export function notAName(text: string): boolean {
  const words = text.toLowerCase().replace(/[’‘]/g, "'").split(/[^\p{L}']+/u).filter(Boolean)
  return words.length > 6 || words.some((w) => SENTENCE_WORDS.has(w))
}

/** A person's name from an answer, or nothing if the answer only talks about the name, or is a
 *  sentence rather than a name. */
export function nameFrom(text: string): string | undefined {
  if (isStall(text)) return undefined
  const name = nameIn(text)
  if (!name || NOT_A_NAME.test(name) || notAName(name) || isStall(name)) return undefined
  return name.split(/\s+/).every((w) => NAME_TALK.test(w)) ? undefined : name
}

/** A box for a person's name on a form ("Next of kin's name", "Mother's maiden name"), not a
 *  business's, a school's or a street's. */
const PERSON_NAME = /\bnames?\b/i
const NOT_A_PERSON = /\b(employer|company|business|organi[sz]ation|school|institution|bank|branch|street|estate|road|town|city|state|country|account type|product)\b/i

/** Is this detail another person's name ("Next of kin's name")? Not the customer's, not a business's. */
export const isOtherPersonName = (def: Pick<FieldDef, 'kind' | 'label'>): boolean =>
  def.kind === 'text' && PERSON_NAME.test(def.label) && !NOT_A_PERSON.test(def.label)

/** How a name is introduced in English and Pidgin: "na Ada Eze", "her name is Ada Eze", "he na Ada Eze",
 *  "dem call am Ada Eze", "it's Ada Eze". Only the name is written. */
const NAME_LEAD = /^\s*(?:(?:(?:my|our|his|her|their|him|im|e|di|the)\s+name\s+(?:is|na|be)|(?:he|she|him|im|e|it)\s+(?:is|na|be)|it'?s|dem\s+(?:dey\s+)?call\s+(?:am|im|him|her)|na)\s+)/i

/** Words that are never a person's name on their own: who they are to the customer, pronouns, and the
 *  little Pidgin and English words of an answer ("na my brother", "he is dead", "na nobody", "Na wa o"). */
const NOT_NAME_WORDS = new Set([
  'brother', 'brothers', 'sister', 'sisters', 'mother', 'mom', 'mum', 'mummy', 'mama', 'father', 'dad', 'daddy', 'papa', 'wife', 'husband', 'son', 'daughter', 'child', 'children', 'kids',
  'uncle', 'aunt', 'aunty', 'auntie', 'cousin', 'nephew', 'niece', 'friend', 'boss', 'partner', 'parent', 'parents', 'sibling', 'relative', 'family', 'spouse', 'fiance', 'fiancee', 'girlfriend', 'boyfriend', 'guardian', 'grandmother', 'grandfather', 'grandma', 'grandpa',
  // Pidgin for who someone is, and titles that stand alone: "na my pikin", "my oga", "my pastor".
  'pikin', 'pikins', 'oga', 'madam', 'sir', 'ma', 'bros', 'bro', 'sis', 'pastor', 'reverend', 'rev', 'imam', 'priest', 'mr', 'mrs', 'miss', 'ms', 'dr', 'doctor', 'alhaji', 'alhaja',
  'dead', 'late', 'died', 'alive', 'nobody', 'nothing', 'none', 'noone', 'someone', 'somebody', 'anybody', 'anyone', 'nil', 'nah', 'nope', 'wa', 'o', 'oh', 'ooo', 'sha', 'sef', 'jare', 'nau',
  'my', 'our', 'his', 'her', 'their', 'him', 'she', 'he', 'it', 'they', 'them', 'me', 'i', 'you', 'we', 'im', 'e', 'dem', 'am', 'na', 'is', 'be', 'the', 'a', 'an', 'of', 'no', 'yes', 'not',
])

/** What is said of someone who has gone or is away ("e don die", "she pass", "he dey abroad"): an answer
 *  about them, not their name. "Don" alone is still a name, so these count only beside another word. */
const NOT_NAME_STATUS = new Set(['die', 'died', 'don', 'dey', 'pass', 'passed', 'away', 'gone', 'abroad', 'sick', 'finish', 'finished', 'again'])

/** Is every word of this a relation, a title, a pronoun or a little word, so that no name is in it at
 *  all? "Abi" and "Mama Ni" are real names and are not here. */
export function onlyNonNameWords(text: string): boolean {
  const words = text.toLowerCase().replace(/[’‘]/g, "'").split(/[^\p{L}']+/u).filter(Boolean)
  if (!words.length) return false
  if (words.every((w) => NOT_NAME_WORDS.has(w))) return true
  return words.length > 1 && words.every((w) => NOT_NAME_WORDS.has(w) || NOT_NAME_STATUS.has(w))
}

export function parseAnswer(def: FieldDef, text: string): string | undefined {
  if (def.kind === 'money') return amountIn(text, true)?.value
  if (def.kind === 'date') {
    const d = date(text)
    return d && d.confidence >= 0.5 ? d.value : undefined
  }
  if (def.kind === 'choice') return matchOption(def, text)
  if (def.kind === 'phone') return phoneIn(text)
  if (def.kind === 'account') return accountIn(text)
  if (def.kind === 'email') return emailIn(text)
  if (def.kind === 'address') return addressIn(text)
  if (def.kind === 'reference') return referenceIn(text)
  if (def.key === 'customerName') return nameFrom(text)
  // Another person's name on the form: written as said ("Mrs Ada Eze"), but never a sentence.
  if (isOtherPersonName(def)) {
    const name = freeText(text.replace(NAME_LEAD, ''), 300)
    return name && !onlyNonNameWords(name) && !notAName(name.replace(/^(?:my|our)\s+\p{L}+,?\s+/iu, '')) ? name : undefined
  }
  if (def.kind === 'text' || def.kind === 'longtext') return freeText(text, def.kind === 'longtext' ? 2000 : 300)
  return undefined
}

/** A plain written answer ("Teacher", "My mother, Mrs Ada Eze"), for a detail with no special
 *  format. Not an answer: "no", "I don't know", "what do you mean?", or a bare yes. */
export function freeText(text: string, max: number): string | undefined {
  // Only thanks or a kind word is never the answer ("Thank you" is not an occupation); nor is a
  // greeting on its own ("Good morning" is not a home address).
  if (kindWords(text) || helloThere(text) || blessingGiven(text)) return undefined
  const t = text
    .replace(/[’‘]/g, "'")
    // "Thank you. Teacher.": the answer is what follows the thanks.
    .replace(/^\s*(?:(?:ok(?:ay)?|alright)[,.!\s]+)?thank(?:s| you)(?: (?:so|very) much)?[,.!\s]+(?=\S)/i, '')
    .replace(/^\s*(?:it'?s|it is|my (?:\p{L}+ ){0,3}\p{L}+ is|i am an?|i'?m an?)\s+/iu, '')
    .replace(/[\s.!]+$/, '')
    .trim()
  if (!t || /\?\s*$/.test(text) || declines(text) || UNSURE.test(norm(text)) || LOST.test(norm(text))) return undefined
  if (/^(yes|yeah|yep|ok|okay|sure|no|nope)$/i.test(t)) return undefined
  if (!/\p{L}|\d/u.test(t)) return undefined
  return (t[0].toUpperCase() + t.slice(1)).slice(0, max)
}

export function hint(def: FieldDef) {
  if (def.kind === 'money') return L.hintMoney
  if (def.kind === 'date') return L.hintDate
  if (def.kind === 'phone') return L.hintPhone
  if (def.kind === 'account') return L.hintAccount
  if (def.kind === 'email') return L.hintEmail
  if (def.kind === 'address') return L.hintAddress
  if (def.kind === 'reference') return L.hintReference
  if (def.key === 'customerName') return L.hintName
  if (def.options) return L.hintOptions({ options: def.options.join(', ') })
  return ''
}

/** "Not sure", "I don't know", "no idea": the customer doesn't know the answer. */
export const UNSURE = /\b(not sure|i(?:'|’)?m not sure|i don(?:'|’)?t know|no idea|can(?:'|’)?t remember|i no know|i no sure|i no sabi|i no remember|i no fit remember)\b/

/** "I don't understand", "what do you mean?", Pidgin "I no understand", "wetin you mean": ask in simpler words. */
export const LOST = /\b(i don'?t understand|don'?t get (it|you|what)|what do you mean|i no understand|i no hear|i no get (wetin|what) you (talk|mean|say)|wetin (you|una) mean|wetin be (that|dat)|talk am again|come again|say (it|that) again|repeat (it|that|the question))\b/
