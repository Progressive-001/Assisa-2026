// The Assisa assistant: an on-device conversation engine. It talks like a polite member of staff
// helping someone fill in a form: it greets the customer, asks their name, uses it, asks one
// question at a time, checks anything it is unsure of, and reads everything back. It never
// invents a value. Every input is redacted FIRST, so a BVN/NIN, card number, PIN or OTP never
// reaches the rest of this file.
//
// Understanding: with AI understanding on, an OpenAI model first says what the message means
// (interpret.ts); `respond()` checks every value it returns against what was said and still
// decides what Assisa says. Without it (switched off, offline, practice mode) its own rules do
// the understanding, as before. It returns a `Turn` (what to say and what changed).

import { fieldDef, LOW_CONFIDENCE, WORKFLOW } from '../../data/workflow'
import { askOrder, field, formOf, isComplaint, notNeeded, reviewOrder } from '../../data/forms'
import type { AssistedRequest, Asking, FieldDef, FieldValue, IdentityState, NoticeChoice, Phase, Workflow } from '../../types'
import { display, needsCheck, withCorrection } from '../request/fields'
import { formatDate } from '../../lib/format'
import { isGuest } from '../guest/guest'
import type { Heard } from '../voice/focus/turn'
import { complaintTypeIn, date, declines, digitWords, emailNumberWords, otherService, outcomeUnclear, redact, understand, type Understanding } from './understand'
import type { Interpretation } from './interpret'

import { freeText, hint, LOST, nameFrom, norm, OPTION_WORDS, present, UNSURE, parseAnswer, sayValue, spellEmail, yesNo, type Values, type ValueUpdate } from './answers'
import {
  changeLine,
  answerPart,
  askLine,
  CORRECTING,
  correctionIn,
  correctionLines,
  digitSwap,
  removedWord,
  swapPair,
  applySwap,
  mentionsIn,
  looksLikeStory,
  statedDetails,
  withoutStatements,
  type Correction,
} from './corrections'
import { aiChanges, GUESSABLE, readAI, safeReply, STORY_FIELDS, UNCONFIRMED } from './evidence'
import { fitsBoxes } from '../forms/cells'
import { likelyFullName, mergeName, readName, spellOut, splitTitle, TITLES } from '../language/names'

// The engine's parts, for code that already imports them from here.
export type { ValueUpdate } from './answers'
export { matchOption, yesNo } from './answers'
export { correctionIn, looksLikeStory, statedDetails, swapPair } from './corrections'
export { readAI, safeReply, UNCONFIRMED } from './evidence'

export type Turn = {
  /** The customer's words, after redaction, to show in the chat. */
  customerText?: string
  /** What the assistant says, in order. */
  say: string[]
  phase: Phase
  asking?: Asking | null
  values?: ValueUpdate[]
  narrative?: string
  removed?: { count: number; kinds: string[] }
  notice?: NoticeChoice
  confirm?: boolean
  /** The last message is the read-back card. */
  readback?: boolean
  /** The customer asked for a service this workflow doesn't cover. */
  otherService?: string
  /** A detail the staff member must check (a name that differs from the verified one). */
  staffCheck?: { key: string; said?: string }
  /** Spoken answers in a row too unclear to use; 0 once one is understood. */
  unclear?: number
  /** The customer's name is settled: how many times it was put right first, and whether it was typed.
   *  Recorded in the audit trail without the name, to check names come out right within two tries. */
  nameConfirmed?: { tries: number; typed?: boolean }
}

export const partOfDay = (now = new Date()) => {
  const h = now.getHours()
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'
}

/** How to address the customer: "Emmanuel", or "Mrs Okafor" when they give a title. */
export function callName(values: Values): string {
  const name = values.customerName?.value?.trim()
  if (!name) return ''
  const parts = name.split(/\s+/)
  const title = values.customerName?.title
  if (title) return `${title} ${parts[parts.length - 1]}`
  if (parts.length > 1 && TITLES.test(parts[0])) return `${parts[0]} ${parts[parts.length - 1]}`
  return parts[0]
}

/** "Thank you, Emmanuel." or "Thank you." when the name is not known yet. */
const named = (text: string, values: Values) => {
  const name = callName(values)
  return name ? text.replace('{name}', `, ${name}`) : text.replace('{name}', '')
}

// ── Script ────────────────────────────────────────────────────────────

export function opening(): Turn {
  return {
    say: [
      // One short, warm opening. It still says plainly that Assisa is a digital assistant.
      `Good ${partOfDay()}. I’m Assisa, the bank’s digital assistant, and I’m here to make this easier. ${isGuest() ? 'You can speak or type.' : 'You can speak, type, or have a staff member help.'} How would you like to continue?`,
    ],
    phase: 'greet',
  }
}

/** The safety notice, once the customer has chosen how to continue. */
const SAFETY = 'Before we begin, never share your PIN, password, OTP, BVN or NIN with me. If the bank needs to confirm who you are, the staff member will do it securely.'

function afterChoice(choice: NoticeChoice): Pick<Turn, 'say' | 'phase'> {
  const how =
    choice === 'voice-or-text' ? 'Alright, just talk to me. You can cut in any time.' :
    choice === 'text-touch' ? 'Okay, type your answers, or tap one I suggest.' :
    'No problem. Just tell the staff member, and they’ll type it.'
  return { say: [how, SAFETY, 'May I know your name, please?'], phase: 'name' }
}

function afterName(values: Values, form: Workflow): Pick<Turn, 'say' | 'phase' | 'asking' | 'readback'> {
  const hello = named(`Nice to meet you{name}.`, values)
  if (form.identityRequired) {
    return { say: [hello, 'The staff member will quickly confirm your details on the bank’s system.'], phase: 'identity', asking: null }
  }
  return startForm([hello], values, form)
}

/** The complaint form starts with the customer's own account of what happened; any other form goes
 *  straight to its questions, one at a time. */
function startForm(lead: string[], values: Values, form: Workflow): Pick<Turn, 'say' | 'phase' | 'asking' | 'readback'> {
  if (isComplaint(form)) return { say: [...lead, 'What can I help you with today?'], phase: 'story', asking: null }
  const next = nextStep(values, form)
  return { ...next, say: [...lead, `Let’s fill in your ${formTitle(form)} together. I’ll ask one question at a time.`, ...next.say] }
}

/** "Same as my account name", "the same as the telephone number": the detail already given that the
 *  answer points to, and its value. A name for any "… name"; otherwise the one detail whose label has
 *  every word said (a phone for a phone, an email for an email). */
function sameAs(text: string, def: FieldDef, form: Workflow, values: Values): { label: string; value: string } | undefined {
  const m = text.match(/\bsame\s+(?:as|with)\s+(?:my|the|your|our)?\s*(.+?)[\s.!]*$/i)
  if (!m) return undefined
  const has = (f: FieldDef) => f.key !== def.key && !!values[f.key]?.value && !values[f.key]?.skipped
  const fits = (f: FieldDef) => f.kind === def.kind || (f.kind === 'text' && def.kind === 'text')
  // "Same as my phone number, my mobile number": each one named is tried; they must agree.
  const found: FieldDef[] = []
  for (const part of m[1].toLowerCase().split(/,|\bor\b|\band\b/)) {
    const said = part.replace(/[^a-z ]/g, ' ').split(/\s+/).filter((w) => w && !['the', 'my', 'your', 'our', 'one', 'above', 'i', 'gave', 'is', 'it'].includes(w))
    if (!said.length) continue
    if (said.includes('name') && def.key !== 'customerName') {
      const name = form.fields.find((f) => f.key === 'customerName')
      if (name && has(name)) found.push(name)
      continue
    }
    found.push(...form.fields.filter((f) => has(f) && fits(f) && said.every((w) => f.label.toLowerCase().split(/[^a-z]+/).some((l) => l.includes(w)))))
  }
  const answers = new Set(found.map((f) => values[f.key].value))
  return found.length && answers.size === 1 ? { label: found[0].label, value: values[found[0].key].value } : undefined
}

/** A name or label inside a sentence: "Main account type" → "main account type", but a name in
 *  capitals throughout ("Debit Card Application Form") or starting with letters like "US" as it is. */
export function inSentence(name: string): string {
  const words = name.split(/\s+/).filter((w) => /^\p{L}/u.test(w))
  const titled = words.length > 1 && words.slice(1).every((w) => /^\p{Lu}/u.test(w))
  return !titled && /^\p{Lu}\p{Ll}/u.test(name) ? name[0].toLowerCase() + name.slice(1) : name
}

/** The form's name as said in a sentence: "Account opening" → "account opening form". */
export function formTitle(form: Workflow) {
  const name = form.name.trim().replace(/[.!?]+$/, '')
  const lower = inSentence(name)
  return /\bform$/i.test(lower) ? lower : `${lower} form`
}

export function afterIdentity(state: IdentityState, values: Values, form: Workflow = WORKFLOW): Turn {
  if (state === 'verified') {
    if (!isComplaint(form)) return startForm([named('Thank you{name}.', values)], values, form)
    return { say: [named('Thank you{name}. What can I help you with today?', values)], phase: 'story' }
  }
  return { say: [named('I’m so sorry{name}, we can’t continue here today. The staff member will help you the usual way.', values)], phase: 'closed' }
}

/** What each complaint type means, in plain words, to check it with the customer. */
const MEANS: Record<string, string> = {
  'Transfer not received': 'the money left your account, but the person you sent it to hasn’t received it.',
  'Unrecognised debit': 'money was taken from your account for something you didn’t do or approve.',
  'Debited twice': 'you were charged twice for one payment.',
  'ATM debited, no cash': 'the ATM took the money from your account but didn’t give you the cash.',
}

/** Asked instead of guessing when what happened to the money is unclear. */
const CLARIFY_OUTCOME = 'Just to make sure I understand: did the money leave your account but not reach the person, or is it still showing in your balance? Please pick the one that fits best, or tell me in your own words.'

function checkQuestion(def: FieldDef, v: FieldValue) {
  if (v.source === 'system') {
    const said = sayValue(def, v.value)
    const what = def.key === 'customerName' ? 'name' : def.label.toLowerCase()
    return `From the bank’s records, I have your ${what}${said ? `, ${said}` : ''}. Is that still right?`
  }
  // Numbers in an email said as words ("thirty seventeen") could be written more than one way.
  if (def.kind === 'email' && v.heard && emailNumberWords(v.heard)) {
    return `Just to be sure, let me spell your email back: ${spellEmail(v.value)}. Is that right?`
  }
  if (def.kind === 'date') return v.heard ? `Just to be sure, you said “${v.heard}”. Do you mean ${formatDate(v.value)}?` : `Just to be sure, was it on ${formatDate(v.value)}?`
  if (def.key === 'complaintType') return MEANS[v.value] ? `Just to make sure I understand: ${MEANS[v.value]} Is that right?` : `Just to be sure, is this about ${v.value.toLowerCase()}?`
  if (def.kind === 'choice') return `Just to be sure, did you mean “${v.value}”?`
  if (def.spoken === 'masked') return `Just to be sure, does your ${def.label.toLowerCase()} end in ${v.value.replace(/\D/g, '').slice(-4)}?`
  if (def.spoken === 'omit') return `Just to be sure, is the ${def.label.toLowerCase()} on the screen right?`
  return `Just to be sure, is the ${def.label.toLowerCase()} ${display(def, v)}?`
}

/** The next thing to ask, or the read-back once everything is there. */
const stepFor = (values: Values, form: Workflow) => nextStep(values, form)
export function nextStep(values: Values, form: Workflow = WORKFLOW): Pick<Turn, 'say' | 'phase' | 'asking' | 'readback'> {
  for (const key of askOrder(form)) {
    const def = field(form, key)!
    const v = values[key]
    if (def.inferred) continue // filled only from what the customer says
    if (def.route === 'staff-only') continue // from the bank's records: the staff member adds it
    if (notNeeded(def, values)) continue // only for another answer ("the account number", but no such account)
    // From the bank's records (after the identity check): confirm it, don't ask for it again.
    if (v?.value && v.source === 'system' && !v.checked) return { say: [checkQuestion(def, v)], phase: 'ask', asking: { key, mode: 'check' } }
    // Optional details are asked once; "I don't have one" is a fine answer.
    if (!v?.value && !v?.skipped) return { say: [def.question ?? `What is the ${def.label.toLowerCase()}?`], phase: 'ask', asking: { key, mode: 'ask' } }
    if (needsCheck(def, v)) return { say: [checkQuestion(def, v)], phase: 'ask', asking: { key, mode: 'check' } }
  }
  // The customer has given everything; details from the bank's records are still to come.
  if (form.fields.some((f) => f.route === 'staff-only' && f.required && !values[f.key]?.value)) {
    return { say: [named('Thank you{name}. The staff member will now add a few details from the bank’s records.', values)], phase: 'staff', asking: null }
  }
  const back = readback(values, form)
  return { say: [named('Thank you{name}, that’s everything. Let me read it back.', values), ...back.say], phase: 'readback', asking: null, readback: true }
}

/** The read-back card on the customer's screen: every detail, private ones masked by policy, and
 *  corrected critical details marked for the customer to check. */
export function readbackCard(values: Values, form: Workflow = WORKFLOW): { key: string; label: string; display: string; corrected: boolean }[] {
  return reviewOrder(form)
    .map((key) => field(form, key)!)
    // A detail only for another answer (the account number of an account they don't have): not shown.
    .filter((f) => !notNeeded(f, values))
    .map((f) => {
      const v = values[f.key]
      const shown = v?.value && !v.skipped ? present(f, v.value).display : display(f, v)
      return { key: f.key, label: f.label, display: shown, corrected: !!(f.critical && v?.corrected) }
    })
}

export function readback(values: Values, form: Workflow = WORKFLOW): Turn {
  if (!isComplaint(form)) return readbackOf(values, form)
  const v = (key: string) => display(fieldDef(key), values[key])
  // Said aloud in a branch, so private details follow the read-back policy: masked, or left on the
  // screen card (which shows everything in full for the customer to check).
  const about = ['phone', 'accountNumber']
    .map((key) => {
      const def = fieldDef(key)
      const said = values[key]?.value ? sayValue(def, values[key].value) : undefined
      return said ? `your ${def.label.toLowerCase()} ${def.spoken === 'masked' ? 'ends in ' + said.replace(/^ending in /, '') : 'is ' + said}` : undefined
    })
    .filter(Boolean)
  const onScreen = form.fields.filter((f) => f.spoken === 'omit' && values[f.key]?.value).map((f) => `your ${f.label.toLowerCase()}`)
  // Critical details that were corrected are named, so the customer confirms them explicitly.
  const corrected = form.fields
    .filter((f) => f.critical && values[f.key]?.corrected && values[f.key]?.value)
    .map((f) => {
      const said = sayValue(f, values[f.key].value)
      return `the ${f.label.toLowerCase()}${said ? `, now ${said}` : ''}`
    })
  const check = corrected.length ? ` You corrected ${corrected.join(' and ')}. Please make sure that’s right too.` : ''
  return {
    say: [
      `${v('complaintType')}: ${v('amount')}, on ${v('txnDate')}, ${v('channel').toLowerCase()}. You’d like the bank to ${v('resolution').toLowerCase()}. Your name is ${v('customerName')}${about.length ? `, ${about.join(' and ')}` : ''}.${onScreen.length ? ` Please check ${onScreen.join(' and ')} on the screen.` : ''}${check} Is everything correct?`,
    ],
    phase: 'readback',
    readback: true,
  }
}

/** The read-back for any form other than the complaint: each detail in the card's order, said the
 *  way the form's policy allows (in full, masked, or left on the screen). */
/** A date as said aloud: "10 October 2026" (not "Sat, 10 Oct 2026"). */
function spokenDate(value: string): string {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return value
  const month = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Number(m[2]) - 1]
  return month ? `${Number(m[3])} ${month} ${m[1]}` : value
}

function readbackOf(values: Values, form: Workflow): Turn {
  const onScreen: string[] = []
  // Each detail said once; details with the same answer said together ("your first and second
  // signatory dates are both 10 October 2026"), not one after another like a loop.
  const said: { labels: string[]; how: 'is' | 'ends in'; value: string }[] = []
  for (const key of reviewOrder(form)) {
    const def = field(form, key)!
    const v = values[key]
    if (!v?.value || v.skipped || def.route === 'staff-only' || notNeeded(def, values)) continue
    const label = inSentence(def.label)
    if (def.spoken === 'omit') {
      onScreen.push(`your ${label}`)
      continue
    }
    const how = def.spoken === 'masked' ? 'ends in' : 'is'
    const value = def.spoken === 'masked' ? v.value.replace(/\D/g, '').slice(-4) : def.kind === 'date' ? spokenDate(v.value) : display(def, v)
    const same = said.find((s) => s.how === how && s.value === value)
    if (same) same.labels.push(label)
    else said.push({ labels: [label], how, value })
  }
  const lines = said.map((s) => {
    if (s.labels.length === 1) return `Your ${s.labels[0]} ${s.how} ${s.value}.`
    const all = `${s.labels.slice(0, -1).join(', ')} and ${s.labels.at(-1)}`
    return s.how === 'is' ? `Your ${all} are all ${s.value}.` : `Your ${all} all end in ${s.value}.`
  })
  const corrected = form.fields
    .filter((f) => f.critical && values[f.key]?.corrected && values[f.key]?.value)
    .map((f) => {
      const said = sayValue(f, values[f.key].value)
      return `the ${f.label.toLowerCase()}${said ? `, now ${said}` : ''}`
    })
  const parts = [
    ...lines,
    onScreen.length ? `Please check ${onScreen.join(' and ')} on the screen.` : '',
    corrected.length ? `You corrected ${corrected.join(' and ')}. Please make sure that’s right too.` : '',
    'Is everything correct?',
  ]
  return { say: [parts.filter(Boolean).join(' ')], phase: 'readback', readback: true }
}

/** Words for the end of the conversation, used after the bank has the request. */
export const goodbye = (values: Values) => named('Thank you so much for your patience{name}. Have a lovely day!', values)

// ── Understanding answers ─────────────────────────────────────────────

/** A short, varied acknowledgement, so it does not sound like a machine. */
function echo(def: FieldDef, value: string, turnNo: number, form: Workflow) {
  const shown = display(def, { value, source: 'customer', at: 0 })
  // One steady style ("… I’ve noted …"), with a little variation in how it starts.
  const opener = turnNo % 2 ? 'Okay.' : 'Thank you.'
  const label = inSentence(def.label)
  if (def.key === 'resolution') return `${opener} I’ll note that you’d like the bank to ${shown.toLowerCase()}.`
  if (def.spoken === 'masked') return `${opener} I’ve noted your ${label}, ${sayValue(def, value)}.`
  if (def.spoken === 'omit') return `${opener} I’ve noted your ${label}.`
  // Another form's details are named, so a short answer makes sense: "your gender, Female". A date
  // in plain words ("10 September 2026", not "Thu, 10 Sept 2026").
  if (!isComplaint(form)) return `${opener} I’ve noted your ${label}, ${def.kind === 'date' ? spokenDate(value) : shown}.`
  return `${opener} I’ve noted ${shown}.`
}

function guessesToUpdates(g: Understanding, keep: (key: string) => boolean): ValueUpdate[] {
  return Object.entries(g)
    .filter(([key]) => keep(key))
    .map(([key, guess]) => ({ key, value: { value: guess.value, source: 'ai-inferred' as const, confidence: guess.confidence, heard: guess.heard } }))
}

function mergeInto(values: Values, updates: ValueUpdate[], form: Workflow) {
  const out = { ...values }
  for (const u of updates) {
    // Only details on this form: a guess about another form's detail is never kept.
    const def = field(form, u.key)
    if (def) out[u.key] = { ...withCorrection(def, values[u.key], u.value), at: 0 }
  }
  return out
}

/** Repeat back only what the assistant is sure of; anything unsure is asked about next anyway. */
function acknowledge(g: Understanding, values: Values) {
  const sure = (guess?: { confidence: number }) => !!guess && guess.confidence >= LOW_CONFIDENCE
  const parts: string[] = []
  if (sure(g.complaintType)) parts.push(g.complaintType!.value.toLowerCase())
  if (sure(g.amount)) parts.push(display(fieldDef('amount'), { value: g.amount!.value, source: 'ai-inferred', at: 0 }))
  if (sure(g.txnDate)) parts.push(`on ${formatDate(g.txnDate!.value)}`)
  if (parts.length) return named(`Oh, I’m sorry to hear that{name}. Okay, so far I have: ${parts.join(', ')}.`, values)
  return named('I’m sorry you’re going through this{name}. Let’s sort it out.', values)
}

/** How strongly the customer's words support the rules' reading of an answer: a day that could be
 *  more than one date ("last Tuesday") or a complaint type from a bare keyword ("transfer") is
 *  checked with the customer before it counts. */
function ruleEvidence(def: FieldDef, said: string, value: string): number {
  if (def.kind === 'date') return date(said)?.confidence ?? 1
  if (def.kind === 'email') return emailNumberWords(said) ? UNCONFIRMED : 1
  if (def.key === 'complaintType') {
    if (said.trim().replace(/[.!]+$/, '').toLowerCase() === value.toLowerCase()) return 1
    return complaintTypeIn(said)?.value === value ? 1 : UNCONFIRMED
  }
  return 1
}

const SENSITIVE_REPLY = 'Please don’t share numbers like that with me. I’ve removed it to keep you safe.'
/** A phone number misheard by a digit looks like a BVN or NIN: it was removed, so ask for it again. */
const MISHEARD_PHONE = 'Sorry, that number didn’t sound like a Nigerian mobile number, so I left it out. Could you say it again slowly, or type it?'

/**
 * The name to keep, and any title said with it ("Chief Nwaeze" → Nwaeze, "Chief"): the title is
 * kept apart to address the customer by, never written on the form as part of the name.
 * A name that was heard (not spelled or typed: those are the customer's own) also gets put right
 * where listening is known to go wrong ("Waeze" → "Nwaeze", "Ade Bayo" → "Adebayo").
 */
function cleanName(name: string | undefined, heard: boolean | undefined): { name?: string; title?: string } {
  if (!name) return {}
  const split = splitTitle(name)
  return { name: heard ? likelyFullName(split.name) : split.name, title: split.title }
}

/** After this many misses (the customer said the name read back was wrong), the name goes in the
 *  typing box for the customer to correct, instead of another round of listening. */
const NAME_MISSES = 2
const NAME_IN_BOX = 'Let’s get it exactly right. I’ve put your name in the box below. Please correct it there, then tap Send.'

/** A name said back with its letters, so the customer can check the spelling by ear:
 *  "Nwaeze David, spelled N, W, A, E, Z, E". */
function nameWithLetters(name: string) {
  const letters = spellOut(name)
  return letters ? `${name}, spelled ${letters}` : name
}

/**
 * Checking and putting right the customer's name, until it is exactly right:
 * - a spoken name (or a spoken correction) is always said back before it counts;
 * - "No" asks for a spelling; a spelled part replaces only that part ("my surname is N-W-A-E-Z-E");
 * - after two misses the name goes in the typing box for the customer to correct, so nobody goes
 *   round in circles;
 * - a typed name is taken as it is.
 * Returns nothing for anything else ("yes", a question…), which the usual steps handle.
 */
function nameTurn(request: AssistedRequest, asking: Asking, text: string, read: ReturnType<typeof readAI>, how: How): Pick<Turn, 'say' | 'phase' | 'asking' | 'values' | 'readback' | 'nameConfirmed'> | undefined {
  const current = request.values.customerName?.value
  // "Not Oluwatoyin, Oluwatosin" (letters after it, or not): that one part of the name put right.
  // (A stray letter before it, "O, not …", is the start of the spelling, not the right name.)
  const swap = swapPair(text.replace(/^\s*\p{L}[,.]\s+/u, ''))
  const swapped = swap && current && swap.good.length > 1 ? applySwap(current, swap, false, true) : undefined
  const said = swapped ? undefined : nameFrom(text) ? readName(text) : undefined
  const spelled = !!said?.spelled.length
  const { name, title } = swapped ? { name: swapped, title: undefined } : cleanName(said ? mergeName(current, said) : read?.values.get('customerName'), how.spoken && !spelled)
  const answer = read?.intent === 'yes' ? 'yes' : read?.intent === 'no' ? 'no' : yesNo(text)
  const misses = asking.tries ?? 0
  const keepTitle = title ?? request.values.customerName?.title
  const keep = (value: string): ValueUpdate => ({ key: 'customerName', value: { value, source: 'customer', heard: text.trim().slice(0, 200), ...(keepTitle && { title: keepTitle }) } })

  if (name && name !== current && answer !== 'yes') {
    // Correcting a name that was said back counts as a miss.
    const missed = asking.mode === 'check' ? misses + 1 : misses
    if (how.spoken) {
      const box = missed >= NAME_MISSES
      return {
        values: [keep(name)],
        say: [box ? `Thank you. I have ${nameWithLetters(name)}. Is that right? If not, please correct it in the box below.` : `Thank you. So your name is ${nameWithLetters(name)}. Is that right?`],
        phase: 'ask',
        asking: { key: 'customerName', mode: 'check', resume: asking.resume, tries: missed, prefill: box ? name : undefined },
      }
    }
    // Typed: the customer's own spelling, taken as it is.
    const form = formOf(request)
    const merged = mergeInto(request.values, [keep(name)], form)
    const lead = asking.mode === 'check' ? `Thank you. I’ve corrected it to ${name}.` : 'Thank you.'
    const nameConfirmed = { tries: missed, typed: true }
    if (asking.resume === 'name') {
      const after = afterName(merged, form)
      return { values: [keep(name)], say: [lead, ...after.say], phase: after.phase, asking: after.asking ?? null, readback: after.readback, nameConfirmed }
    }
    if (asking.resume === 'story' && isComplaint(form)) return { values: [keep(name)], say: [lead, 'Now, tell me what happened.'], phase: 'story', asking: null, nameConfirmed }
    const next = nextStep(merged, form)
    return { values: [keep(name)], say: [lead, ...next.say], phase: next.phase, asking: next.asking, readback: next.readback, nameConfirmed }
  }

  if (answer === 'no' && asking.mode === 'check') {
    const missed = misses + 1
    if (missed >= NAME_MISSES && current) {
      return { say: [NAME_IN_BOX], phase: 'ask', asking: { key: 'customerName', mode: 'ask', resume: asking.resume, tries: missed, prefill: current } }
    }
    return {
      say: ['Sorry about that. Please spell your name for me, letter by letter, or type it.'],
      phase: 'ask',
      asking: { key: 'customerName', mode: 'ask', resume: asking.resume, tries: missed },
    }
  }
  return undefined
}

/** How a turn reached Assisa: spoken (and what listening knew about the voice) or typed. */
export type How = { spoken?: boolean; heard?: Heard }

const UNCLEAR = 'Sorry, I didn’t catch that clearly. Could you say it again, please?'
const unclearOffer = () =>
  `It’s a little noisy here, so I may be missing what you say. You can type your answer below${isGuest() ? '' : ', or the staff member can help you'}. Or try again, speaking close to the screen.`

/**
 * One customer turn. `ai`: what the AI understood the message to mean (optional; checked here).
 *
 * Heard speech is not automatically the customer's answer (Focused Listening Plan §2, §6): when
 * listening wasn't sure the voice was the customer's, or two voices overlapped, the words count
 * only if they really answer what Assisa asked. If they don't ("Please go to counter four" when
 * asked for the amount), Assisa asks the customer to say it again instead of guessing, and after
 * two unclear tries offers typing (or the staff member). The unclear words are not added to the
 * conversation or the form: they may be someone else's.
 */
export function respond(request: AssistedRequest, raw: string, ai?: Interpretation, how: How = {}): Turn {
  const turn = respondTo(request, raw, ai, how)
  const doubtful = how.spoken && !!how.heard && (how.heard.focus === 'unsure' || how.heard.overlap)
  const tookNothing =
    !turn.values?.length && turn.phase === request.phase && !turn.notice && !turn.otherService && !turn.confirm && !turn.removed && !turn.staffCheck && !turn.narrative
  // From a voice that may not be the customer's, a number in passing ("counter four") is not an amount.
  const passing = doubtful && (turn.values ?? []).some((u) => field(formOf(request), u.key)?.kind === 'money' && !plainAmount(raw))
  if (!doubtful || (!tookNothing && !passing)) return spellBack(request, { ...turn, unclear: 0 }, how)
  const unclear = (request.unclearHeard ?? 0) + 1
  return { say: [unclear >= 2 ? unclearOffer() : UNCLEAR], phase: request.phase, asking: request.asking, unclear }
}

/** After this many misses, a spoken email also goes in the typing box to correct. */
const EMAIL_MISSES = 2

/**
 * A spoken email is spelled back before it counts, so a customer who can't read the screen can
 * check it by ear: "Let me spell it back: A, D, E, 2, 2, 1, at gmail dot com. Is that right?"
 * (The rest of the form shows it masked, and the read-back never says it.) This catches a new
 * email however it came (an answer, a correction, a "no, it's …"), and asks before moving on;
 * "yes" then carries on exactly where Assisa was. A typed email is the customer's own: not spelled.
 */
function spellBack(request: AssistedRequest, turn: Turn, how: How): Turn {
  if (!how.spoken || !['ask', 'readback', 'correct'].includes(request.phase)) return turn
  const update = turn.values?.find((u) => u.key === 'email')
  const value = update?.value.value
  if (!value || update.value.skipped || update.value.checked || value === request.values.email?.value) return turn
  if (turn.asking?.key === 'email' && turn.asking.mode === 'check') return turn // already being checked
  const was = request.asking?.key === 'email' ? request.asking : undefined
  const misses = (was?.misses ?? 0) + (was?.mode === 'check' ? 1 : 0)
  const fix = !!was?.fix || request.phase !== 'ask' || !!request.asking?.fix
  const box = misses >= EMAIL_MISSES
  const lead = request.values.email?.value ? 'Thank you, I’ve changed your email address.' : 'Thank you.'
  const ask = `Let me spell it back, so you can check: ${spellEmail(value)}. Is that right?${box ? ' If not, please correct it in the box below.' : ''}`
  const pre = turn.say[0] === SENSITIVE_REPLY ? [SENSITIVE_REPLY] : []
  return {
    ...turn,
    say: [...pre, `${lead} ${ask}`],
    phase: 'ask',
    asking: { key: 'email', mode: 'check', fix: fix || undefined, resume: was?.resume, misses, prefill: box ? value : undefined },
    readback: undefined,
  }
}

/** An amount said as an amount: with naira or a size word, or as (nearly) the whole answer. */
function plainAmount(text: string) {
  if (/naira|₦|\bngn\b|\bn\s?\d|\d\s?k\b|hundred|thousand|million|billion/i.test(text)) return true
  const words = text.toLowerCase().match(/[a-z]+|\d[\d,.]*/g) ?? []
  const numberish = words.filter((w) => /^\d/.test(w) || NUMBER_WORDS.has(w)).length
  return words.length > 0 && numberish / words.length >= 0.6
}
const NUMBER_WORDS = new Set('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety and it is was'.split(' '))

function respondTo(request: AssistedRequest, raw: string, ai: Interpretation | undefined, how: How): Turn {
  const clean = redact(raw)
  const text = clean.text
  const base: Partial<Turn> = { customerText: text, removed: clean.removed ? { count: clean.removed, kinds: clean.kinds } : undefined }
  // Asked for a phone number, and an 11-digit number starting with 0 was removed: most likely the
  // phone number, misheard by a digit (a mobile number is kept; a BVN or NIN is not, so it stays removed).
  const askedPhone = request.phase === 'ask' && !!request.asking && formOf(request).fields.find((f) => f.key === request.asking!.key)?.kind === 'phone'
  const misheardPhone = askedPhone && clean.kinds.length === 1 && clean.kinds[0] === 'possible BVN/NIN' && /(?:^|\D)0\d{10}(?:\D|$)/.test(digitWords(raw).replace(/[\s-]/g, ''))
  if (misheardPhone) return { ...base, say: [MISHEARD_PHONE], phase: 'ask', asking: request.asking }
  const pre = clean.removed ? [SENSITIVE_REPLY] : []
  const t = norm(text)
  const turnNo = request.chat.length
  // Everything below asks, checks and reads back the details of this request's own form.
  const form = formOf(request)
  const complaint = isComplaint(form)
  const merge = (values: Values, updates: ValueUpdate[]) => mergeInto(values, updates, form)
  const nextStep = (values: Values) => stepFor(values, form)
  const read = readAI(ai, request.values, text, form)
  // The AI's suggested words for an off-script moment, if they pass the safety checks.
  const aiReply = safeReply(ai?.reply)
  /** The AI's reply, ending on the question (added if the reply doesn't already ask one). */
  const replyThen = (question: string) => (aiReply!.includes('?') ? aiReply! : `${aiReply} ${question}`)

  /** A correction, from the AI's reading when there is one, otherwise from the rules. */
  const fixFor = (current: string | undefined, includeNew: boolean): Correction | undefined => {
    if (!read) return guardVerified(correctionIn(request.values, text, current, { form }))
    const fix = aiChanges(read, request.values, current, includeNew, form)
    if (fix) return guardVerified(fix)
    // The AI saw a correction but nothing usable came of it (a letter swap, say): the rules may.
    // So may the customer's own words, when they put a word or digits right outright ("it is
    // Olumore, not Olumoro", "remove the word Number"), even if the AI read the message as an answer.
    const plain = !!(swapPair(text) || removedWord(text) || digitSwap(text))
    return read.intent === 'correction' || read.intent === 'add_detail' || plain ? guardVerified(correctionIn(request.values, text, current, { form })) : undefined
  }
  /** A detail confirmed against the bank's identity record is never changed by what the customer
   *  says: a different version is held for the staff member to check. */
  const guardVerified = (fix: Correction | undefined): Correction | undefined => {
    if (!fix || 'held' in fix && !('update' in fix)) return fix
    const locked = (key: string) => !!request.values[key]?.verified
    if ('ask' in fix) return locked(fix.ask.key) ? { held: { def: fix.ask } } : fix
    const all = [fix, ...(fix.also ?? [])].filter((c): c is Extract<Correction, { update: ValueUpdate }> => 'update' in c)
    const hit = all.find((c) => locked(c.def.key))
    if (!hit) return fix
    const held = { def: hit.def, said: hit.update.value.value }
    const rest = all.filter((c) => !locked(c.def.key))
    return rest.length ? { ...rest[0], also: rest.slice(1), then: fix.then, held } : { held, then: fix.then }
  }
  /** What Assisa says when the customer disputes the name on the bank's record: once in full, once
   *  briefly, then nothing more (the staff member is already reviewing it; no loop). */
  const heldLine = (h: { def: FieldDef; said?: string }) => {
    if (h.def.key !== 'customerName') return `I have your ${h.def.label.toLowerCase()} from the bank’s records. I’ll ask the staff member to review it with you.`
    const before = request.identity?.disputes ?? 0
    if (before === 0) return 'I have a different name on the bank’s record. Since you’ve said it isn’t correct, I’ll ask the staff member to review it before we continue.'
    if (before === 1) return 'I understand. The staff member will review your name with you.'
    return ''
  }
  /** During the review, a question about one detail ("What about the type of transaction?"): say
   *  what it is (masked if private), or ask for it if it's missing. Never stored as a value. */
  const aboutDetail = (): Turn | undefined => {
    const named = mentionsIn(text, undefined, form)
    if (named.length !== 1 || !ABOUT.test(t) || CORRECTING.test(t)) return undefined
    const def = named[0].def
    const v = request.values[def.key]
    if (!v?.value) return { ...base, ...nextStep(request.values) }
    const said = sayValue(def, v.value)
    const what = def.label.toLowerCase()
    const line = said ? `The ${what} is ${def.spoken === 'masked' ? `the one ${said}` : said}.` : `Your ${what} is on the screen.`
    return { ...base, say: [...pre, `${line} If that’s not right, just tell me the right one. Is there anything else you’d like to change?`], phase: 'correct' }
  }
  /** After a change during the review: ask for anything still missing or unsure (the gate);
   *  otherwise update the card on screen and ask about other changes, without reading it all again. */
  const reviewAfter = (merged: Values): Pick<Turn, 'say' | 'phase'> & Partial<Turn> => {
    const step = nextStep(merged)
    if (!step.readback) return step
    return { say: [REVIEW_UPDATED], phase: 'correct', asking: null, readback: true }
  }
  /** The AI's fuller account of what happened, if this message added to it. */
  const storyUpdate = (): ValueUpdate[] =>
    complaint && read?.story && read.story !== request.values.description?.value
      ? [{ key: 'description', value: { value: read.story, source: 'ai-inferred', heard: [request.values.description?.heard ?? request.values.description?.value, text].filter(Boolean).join(' ') } }]
      : []

  /** Fix a detail the customer corrected, then carry on with `after`; or ask for the right value. */
  const applyCorrection = (fix: Correction, after: (merged: Values) => Pick<Turn, 'say' | 'phase'> & Partial<Turn>, askAs: Partial<Asking>): Turn => {
    if ('ask' in fix) {
      return { ...base, say: [...pre, askLine(fix.ask, !!fix.adding), hint(fix.ask)].filter(Boolean), phase: 'ask', asking: { key: fix.ask.key, mode: 'ask', ...askAs } }
    }
    const all = 'update' in fix ? [fix, ...(fix.also ?? [])].filter((c): c is Extract<Correction, { update: ValueUpdate }> => 'update' in c) : []
    const updates = all.map((c) => c.update)
    // A change to a verified detail is held for the staff member, not applied.
    const held = fix.held
    const staffCheck = held ? { key: held.def.key, said: held.said } : undefined
    const lines = [all.length ? correctionLines(all) : '', held ? heldLine(held) : ''].filter(Boolean)
    // Another detail they said is wrong, with no new value yet: ask for it next, then carry on.
    if (fix.then) {
      return { ...base, values: updates, staffCheck, say: [...pre, ...lines, askLine(fix.then, false), hint(fix.then)].filter(Boolean), phase: 'ask', asking: { key: fix.then.key, mode: 'ask', ...askAs } }
    }
    const next = after(merge(request.values, updates))
    return { ...base, values: updates, staffCheck, ...next, say: [...pre, ...lines, ...next.say] }
  }

  switch (request.phase) {
    case 'greet': {
      if (/paper/.test(t)) return { ...base, say: [...pre, 'That’s alright. The staff member will give you the paper form.'], phase: 'closed' }
      const choice: NoticeChoice | undefined =
        /staff|help me|you fill|fill it|someone|type for me|una help me|make (dem|una|you) (help|fill)/.test(t) ? 'staff-assisted' :
        /type|write|text|tap/.test(t) ? 'text-touch' :
        /speak|talk|voice|say|mic|i wan talk|make i talk/.test(t) ? 'voice-or-text' : undefined
      if (!choice) return { ...base, say: [...pre, 'Sorry, would you like to talk to me, type, or have the staff member type for you?'], phase: 'greet' }
      const next = afterChoice(choice)
      return { ...base, notice: choice, say: [...pre, ...next.say], phase: next.phase }
    }

    case 'name': {
      const said = statedDetails(text, form).find((s) => s.def.key === 'customerName')?.value ?? parseAnswer(fieldDef('customerName'), text)
      const fromAI = read?.values.get('customerName')
      // Never a shorter or different-looking name than the customer said: the AI's reading counts only
      // if it keeps every part ("Ogunde Ìkẹyìn" is not "Ogunde"). A spelled name is the customer's
      // own: it always wins.
      const spelled = !!readName(text)?.spelled.length
      const { name, title } = cleanName(!spelled && fromAI && (!said || fromAI.split(/\s+/).length >= said.split(/\s+/).length) ? fromAI : said, how.spoken && !spelled)
      if (!name) return { ...base, say: [...pre, aiReply ? replyThen('May I know your name, please?') : 'Sorry, I didn’t quite catch your name. Could you say it again, or spell it for me?'], phase: 'name' }
      const updates: ValueUpdate[] = [{ key: 'customerName', value: { value: name, source: 'customer', heard: text.trim().slice(0, 200), ...(title && { title }) } }]
      // A spoken name can be misheard, especially a Yoruba, Igbo or Hausa one: say it back first.
      if (how.spoken) {
        return { ...base, values: updates, say: [...pre, `Thank you. Just to be sure I got your name right: ${nameWithLetters(name)}. Is that correct? If not, please spell it for me, or type it.`], phase: 'ask', asking: { key: 'customerName', mode: 'check', resume: 'name' } }
      }
      const next = afterName(merge(request.values, updates), form)
      return { ...base, values: updates, say: [...pre, ...next.say], phase: next.phase, asking: next.asking ?? null, readback: next.readback, nameConfirmed: { tries: 0, typed: true } }
    }

    case 'identity': {
      const fix = fixFor(undefined, true)
      if (fix) return applyCorrection(fix, () => ({ say: ['The staff member is just confirming your details.'], phase: 'identity' }), { resume: complaint ? 'story' : undefined })
      return { ...base, say: [...pre, 'Please bear with me a moment. The staff member is just confirming your details.'], phase: 'identity' }
    }

    case 'story': {
      if (!complaint) return { ...base, ...nextStep(request.values) }
      // Corrections come first: "that name is not correct, my name is …" is not a request for
      // another service ("update my details").
      const fix = fixFor(undefined, false)
      const other = fix ? undefined : read ? read.other : otherService(text)
      if (other) return { ...base, ...offerOther(other, request.values, form) }
      // Take out "my name is …" and the like first: only what's left can be their story.
      const stated = statedDetails(text, form)
      const story = read?.story ?? withoutStatements(text, stated)
      // Details from the story itself (amount, date…) are guesses below; only changes to details
      // already given are corrections here.
      const isStory = read ? read.intent === 'story' || !!read.story : looksLikeStory(story)
      if (fix && !('update' in fix && isStory)) return applyCorrection(fix, () => ({ say: ['Now, tell me what happened.'], phase: 'story' }), { resume: 'story' })
      if (!isStory) {
        // Not a story: they repeated a detail we have, said something short, or something unrelated.
        if (aiReply && !stated.length) return { ...base, say: [...pre, replyThen('What can I help you with today?')], phase: 'story' }
        const lead = stated.length ? 'Thank you, I have that.' : 'Sorry, I didn’t quite follow.'
        return { ...base, say: [...pre, `${lead} Please tell me what happened with your money or account. For example, “I sent 20,000 naira and it didn’t arrive.”`], phase: 'story' }
      }
      // A correction and a story in one breath: fix the detail, then take the story.
      const fixed = fix && 'update' in fix ? [fix, ...(fix.also ?? [])].filter((c): c is Extract<Correction, { update: ValueUpdate }> => 'update' in c) : []
      const before = merge(request.values, fixed.map((c) => c.update))
      const g = understand(story)
      // The AI's checked values for this story take the place of the rules' guesses.
      for (const [key, value] of read?.values ?? []) {
        if (key in GUESSABLE) g[key as keyof Understanding] = { value, confidence: read?.evidence.get(key) ?? UNCONFIRMED, heard: read?.heard.get(key) }
      }
      // What happened to the money is unclear ("it went through, but my balance didn't change"):
      // no complaint type is kept, not even the AI's; Assisa asks (below).
      if (outcomeUnclear(text) || outcomeUnclear(story)) delete g.complaintType
      const updates = [...fixed.map((c) => c.update), ...guessesToUpdates(g, (key) => !fixed.some((c) => c.def.key === key) && (!before[key] || before[key].source === 'ai-inferred'))]
      // Anything else they said outright in the story (an email, say), for details still empty.
      for (const [key, value] of read?.values ?? []) {
        if (!(key in GUESSABLE) && !before[key]?.value && !updates.some((u) => u.key === key) && (read?.evidence.get(key) ?? 0) >= LOW_CONFIDENCE) updates.push({ key, value: { value, source: 'customer' } })
      }
      // The AI's tidied account is marked as AI; the customer's exact words are kept beside it.
      updates.push({ key: 'description', value: read?.story ? { value: story, source: 'ai-inferred', heard: text } : { value: story, source: 'customer' } })
      const merged = merge(request.values, updates)
      const next = nextStep(merged)
      // What happened to the money is unclear: ask, with the options, instead of choosing one.
      if (outcomeUnclear(story) && next.asking?.key === 'complaintType' && next.asking.mode === 'ask') {
        next.say = [CLARIFY_OUTCOME]
        next.asking = { ...next.asking, tries: 1 } // asked once: not again in the same words
      }
      const fixedSay = fixed.map((c, i) => changeLine(c.def, c.update.value.value, !!c.adding, i > 0))
      return { ...base, narrative: story, values: updates, say: [...pre, ...fixedSay, acknowledge(g, merged), ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
    }

    case 'ask': {
      const asking = request.asking
      if (!asking) return { ...base, ...nextStep(request.values) }
      const def = field(form, asking.key)
      if (!def) return { ...base, ...nextStep(request.values) }
      if (def.key === 'customerName' && !asking.fix) {
        const named = nameTurn(request, asking, text, read, how)
        if (named) return { ...base, ...named, say: [...pre, ...named.say] }
      }
      // "Same as my account name", "the same as the telephone number": that detail's answer.
      const same = asking.mode === 'ask' && !asking.detail ? sameAs(text, def, form, request.values) : undefined
      if (same) {
        const updates: ValueUpdate[] = [{ key: def.key, value: { value: same.value, source: 'customer', heard: text.trim().slice(0, 300) } }]
        const next = nextStep(merge(request.values, updates))
        // Too long for the boxes on the form (an email in 24 boxes): written whole there, smaller.
        const small = fitsBoxes(def, same.value) ? '' : ' It’s a little long for the boxes on the form, so it will be written smaller there.'
        return { ...base, values: updates, say: [...pre, `Thank you. I’ve used your ${inSentence(same.label)} for the ${inSentence(def.label)}.${small}`, ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
      }
      if (asking.detail) {
        // What goes in the space beside the option they chose ("Others (Specify)"): kept with it.
        const detail = freeText(text, 120)
        if (!detail && (asking.tries ?? 0) < 1) return { ...base, say: [...pre, `Sorry, I didn’t quite get that. Which ${def.label.toLowerCase()} would you like?`], phase: 'ask', asking: { ...asking, tries: 1 } }
        const updates: ValueUpdate[] = detail ? [{ key: def.key, value: { value: `${asking.detail}: ${detail}`, source: 'customer', heard: text.trim().slice(0, 300) } }] : []
        const next = nextStep(merge(request.values, updates))
        const said = detail ? `Thank you. I’ve noted ${detail}.` : 'That’s alright. The staff member can write it in.'
        return { ...base, values: updates, say: [...pre, said, ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
      }
      // The answer to this question: the AI's checked value, or the rules' own reading (unless the
      // AI is sure the message is something else, like a correction or a story).
      const fromAI = read?.values.get(def.key)
      const whole = fromAI ?? (read && read.intent !== 'answer' && read.intent !== 'yes' && read.intent !== 'no' ? undefined : parseAnswer(def, text))
      // Corrections come first: the customer may be putting an earlier detail right, whatever was
      // asked. (If they answered this question too, details never given are noted with the answer.)
      const fix = fixFor(def.key, !whole)
      // Another service only when it isn't a correction.
      const other = fix ? undefined : read ? read.other : def.key === 'complaintType' ? otherService(text) : undefined
      if (other) return { ...base, ...offerOther(other, request.values, form) }
      // With a correction in the message, only the part before it can answer this question:
      // "123 Main Street. Also, my phone number is wrong." → the address is "123 Main Street".
      // Only a real answer counts: talk about the mistake ("Oh, I think there's a mistake.") is not
      // an answer to this question, and neither is anything the AI says isn't an answer.
      const split = !fromAI && !!fix && mentionsIn(text, def.key, form).length > 0
      const own = split ? answerPart(text, def.key, form) : text
      const ownIsAnswer = !split || ((!read || read.intent === 'answer') && !!own && !CORRECTING.test(norm(own)) && !/\b(mistake|mistaken|wrong|i think)\b/i.test(own))
      const direct = split ? (ownIsAnswer ? parseAnswer(def, own) : undefined) : whole
      if (fix && direct && (fromAI || split) && asking.mode === 'ask' && !asking.fix && asking.resume !== 'story' && !('held' in fix && 'update' in fix)) {
        // A correction and this question's answer in one breath: take both, then carry on.
        const all = 'update' in fix ? [fix, ...(fix.also ?? [])].filter((c): c is Extract<Correction, { update: ValueUpdate }> => 'update' in c) : []
        const updates = [...all.map((c) => c.update), { key: def.key, value: { value: direct, source: 'customer' as const } }, ...storyUpdate()]
        const lines = [echo(def, direct, turnNo, form), all.length ? correctionLines(all) : ''].filter(Boolean)
        if ('held' in fix && !('update' in fix)) lines.push(heldLine(fix.held))
        const then = 'ask' in fix ? fix.ask : fix.then
        if (then) return { ...base, values: updates, say: [...pre, ...lines, askLine(then, false), hint(then)].filter(Boolean), phase: 'ask', asking: { key: then.key, mode: 'ask' } }
        const next = nextStep(merge(request.values, updates))
        return { ...base, values: updates, say: [...pre, ...lines, ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
      }
      if (fix) {
        return applyCorrection(
          fix,
          (merged) =>
            asking.fix ? reviewAfter(merged)
            : asking.mode === 'check' && merged[def.key] ? { say: [checkQuestion(def, merged[def.key])], phase: 'ask', asking }
            : { say: [def.question ?? `What is the ${def.label.toLowerCase()}?`], phase: 'ask', asking: { ...asking, tries: 0 } },
          { resume: asking.resume, fix: asking.fix },
        )
      }
      const updates: ValueUpdate[] = []
      let said = 'Thank you.'
      let nameConfirmed: Turn['nameConfirmed']

      // An optional detail the customer doesn't have.
      // "I don't have one" needs the customer's own words saying so; the AI's reading alone isn't
      // enough (a phone number given to the email question is not "no email").
      const saysNo = declines(text) || /\b(no|not|none|nothing|don(?:'|’)?t|haven(?:'|’)?t|without|no get|i no)\b/.test(t)
      const declined = (read ? read.declined.has(def.key) || read.intent === 'decline' : declines(text)) && saysNo
      if (!def.required && asking.mode === 'ask' && !direct && declined) {
        updates.push({ key: def.key, value: { value: '', source: 'customer', skipped: true } })
        const next = nextStep(merge(request.values, updates))
        return { ...base, values: updates, say: [...pre, 'That’s alright. We can continue without it.', ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
      }

      if (asking.mode === 'check') {
        const answer = read?.intent === 'yes' ? 'yes' : read?.intent === 'no' ? 'no' : yesNo(text)
        const have = request.values[def.key]
        if (direct && answer !== 'yes' && have?.value === direct) {
          // What they said still comes to the same value: nothing was corrected, so don't say it was.
          // Ask plainly, and how to say it differently if it's wrong.
          const now = sayValue(def, direct)
          const ask = now ? `I still have ${now}. Is that right?` : `Is the ${def.label.toLowerCase()} on the screen right?`
          return { ...base, say: [...pre, `${ask} If not, please tell me the right ${def.label.toLowerCase()}. ${hint(def)}`.trim()], phase: 'ask', asking }
        }
        if (direct && answer !== 'yes') {
          updates.push({ key: def.key, value: { value: direct, source: 'customer' } })
          const now = sayValue(def, direct)
          said = now ? `Sorry about that. I’ve corrected it to ${now}.` : 'Sorry about that. I’ve corrected it. Please check it on the screen.'
        } else if (answer === 'yes') {
          updates.push({ key: def.key, value: { ...request.values[def.key], checked: true } })
          said = 'Thank you.'
          if (def.key === 'customerName' && !asking.fix) nameConfirmed = { tries: asking.tries ?? 0 }
        } else if (answer === 'no') {
          const again =
            def.key === 'customerName' ? 'Sorry about that. Please spell your name for me, or type it.'
            : def.options ? `Sorry about that. ${def.simpler ?? def.question}`
            : `Sorry about that. What’s the right ${def.label.toLowerCase()}?`
          return { ...base, say: [...pre, again, def.options || def.key === 'customerName' ? '' : hint(def)].filter(Boolean), phase: 'ask', asking: { key: def.key, mode: 'ask', resume: asking.resume, fix: asking.fix, misses: (asking.misses ?? 0) + 1 } }
        } else {
          return { ...base, say: [...pre, aiReply ? replyThen(checkQuestion(def, request.values[def.key])) : 'Sorry, is that a yes or a no?'], phase: 'ask', asking }
        }
      } else {
        // Asked what happened, and the answer leaves it unclear: ask, don't pick a type.
        // "So I think it is something else" is a plain answer, even with the unclear part before it.
        // Asked once already: don't repeat the same question; offer the buttons and the staff member.
        if (def.key === 'complaintType' && outcomeUnclear(text) && !OPTION_WORDS['Something else'].test(t)) {
          if (asking.tries) return { ...base, say: [...pre, 'I’m sorry, I’m having trouble with this one. You can tap one of the answers below, or the staff member can fill it in for you.'], phase: 'ask', asking: { ...asking, tries: asking.tries + 1 } }
          return { ...base, say: [...pre, CLARIFY_OUTCOME], phase: 'ask', asking: { ...asking, tries: 1 } }
        }
        if (def.key === 'complaintType' && outcomeUnclear(text)) {
          updates.push({ key: def.key, value: { value: 'Something else', source: 'customer', heard: text.trim().slice(0, 300) } })
          const next = nextStep(merge(request.values, updates))
          return { ...base, values: updates, say: [...pre, echo(def, 'Something else', turnNo, form), ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
        }
        if (!direct) {
          // "Yes, I have it": they have it, so ask them to say it, like a person would.
          const saysYes = read ? read.intent === 'yes' : yesNo(text) === 'yes'
          if (saysYes && def.askFor) return { ...base, say: [...pre, def.askFor], phase: 'ask', asking: { ...asking, tries: 0 } }
          const tries = (asking.tries ?? 0) + 1
          // "I don't have it" for a detail an uploaded form needs: move on, and leave it for the staff
          // member (the form can't be sent without it). Asking again would only go round in circles.
          if (!complaint && def.required && asking.mode === 'ask' && /\b(?:don'?t|do not|dont|no)\s+(?:have|get|know)\b|\bhaven'?t got\b/.test(t)) {
            const skipped: ValueUpdate[] = [{ key: def.key, value: { value: '', source: 'customer', skipped: true, heard: text.trim().slice(0, 300) } }]
            const next = nextStep(merge(request.values, skipped))
            return { ...base, values: skipped, say: [...pre, 'That’s alright. The staff member will help you with it before the form is sent.', ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
          }
          // "Not sure" / "I don't know" for a detail the form needs: help, don't pretend it was noted.
          if (UNSURE.test(t) && !aiReply) {
            return { ...base, say: [...pre, `That’s okay. ${def.simpler ?? def.question ?? ''} If you don’t know it, the staff member can help you find it.`.replace(/\s+/g, ' ').trim()], phase: 'ask', asking: { ...asking, tries } }
          }
          // Something off-script (a question, "why do you need that?", an aside): the AI's checked reply.
          if (aiReply && tries <= 3) return { ...base, say: [...pre, replyThen(def.simpler ?? def.question ?? '')], phase: 'ask', asking: { ...asking, tries } }
          // They didn't understand, or it didn't work the first time: ask again in simpler words.
          // Don't repeat the same thing after that: offer the buttons and the staff member.
          const lost = LOST.test(t)
          const again =
            tries === 1 || lost
              ? `${lost ? 'Of course, let me put it another way.' : 'Sorry, I didn’t quite get that.'} ${def.simpler ?? def.question ?? ''} ${def.askFor ? '' : hint(def)}`
              : `I’m sorry, I’m having trouble with this one. ${def.options ? 'You can tap one of the answers below, or' : 'You can type it, or'} the staff member can fill it in for you.`
          return { ...base, say: [...pre, again.replace(/\s+/g, ' ').trim()], phase: 'ask', asking: { ...asking, tries } }
        }
        const evidence = fromAI && direct === fromAI ? (read?.evidence.get(def.key) ?? UNCONFIRMED) : ruleEvidence(def, own, direct)
        if (evidence < LOW_CONFIDENCE) {
          // Only the AI reads it this way: ask the customer before it counts.
          const v: FieldValue = { value: direct, source: 'ai-inferred', confidence: evidence, heard: read?.heard.get(def.key) ?? date(own)?.heard ?? own, at: 0 }
          return { ...base, values: [{ key: def.key, value: v }], say: [...pre, checkQuestion(def, v)], phase: 'ask', asking: { ...asking, mode: 'check', tries: 0 } }
        }
        // Written one letter to a box on the form, and too long for its boxes: ask for a shorter one
        // (twice at most; then the staff member helps shorten it on the form).
        const tooLong = !fitsBoxes(def, direct)
        if (tooLong) {
          const room = def.place?.cells?.length ?? 0
          if ((asking.tries ?? 0) < 2) {
            const shorter = def.kind === 'address' ? 'Could you give me a shorter version, maybe without the state?' : 'Could you give me a shorter version?'
            return { ...base, say: [...pre, `That’s a little long for the boxes on the form: there’s room for ${room} letters and spaces. ${shorter}`], phase: 'ask', asking: { ...asking, tries: (asking.tries ?? 0) + 1 } }
          }
        }
        // "Not sure" is an answer only after the options were offered once.
        if (direct === 'Not sure' && !asking.unsure) {
          return { ...base, say: [...pre, `That’s okay. ${def.simpler ?? def.question ?? ''}`.trim()], phase: 'ask', asking: { ...asking, unsure: true, tries: 0 } }
        }
        updates.push({ key: def.key, value: { value: direct, source: 'customer', heard: own.trim().slice(0, 300) } })
        said =
          direct === 'Not sure' ? 'No problem. I’ll mark it as not known for now.'
          : tooLong ? 'Thank you. It’s longer than the boxes on the form, so the staff member will help shorten it there.'
          : echo(def, direct, turnNo, form)
      }

      // Keep anything else the customer volunteered for details still missing.
      if (read) {
        for (const [key, value] of read.values) {
          if (key !== def.key && !request.values[key]?.value && (read.evidence.get(key) ?? 0) >= LOW_CONFIDENCE) updates.push({ key, value: { value, source: 'customer' } })
        }
        updates.push(...storyUpdate())
      } else {
        updates.push(...guessesToUpdates(understand(text), (key) => key !== def.key && !request.values[key] && !!field(form, key)))
        // They explained more about what happened while answering: add it to their own words.
        const story = request.values.description?.value ?? ''
        if (complaint && STORY_FIELDS.has(def.key) && text.split(/\s+/).length >= 10 && looksLikeStory(text) && !story.includes(text)) {
          updates.push({ key: 'description', value: { value: story ? `${story} ${text}` : text, source: 'customer' } })
        }
      }
      const merged = merge(request.values, updates)
      const next = nextStep(merged)
      if (asking.resume === 'name') {
        // The name is settled (confirmed, corrected or spelled): on to the identity check.
        const after = afterName(merged, form)
        return { ...base, values: updates, say: [...pre, ...after.say], phase: after.phase, asking: after.asking ?? null, readback: after.readback, nameConfirmed }
      }
      if (asking.resume === 'story' && complaint) {
        // Asked because the customer corrected it before telling their story: back to the story.
        return { ...base, values: updates, say: [...pre, said, 'Now, tell me what happened.'], phase: 'story', asking: null, nameConfirmed }
      }
      if (asking.fix) {
        // A correction during the review: say what changed, update the card, ask about more changes.
        const after = reviewAfter(merged)
        const line = updates[0] && updates[0].key === def.key ? correctionLines([{ def, update: updates[0] }]) : 'Thank you. I’ve corrected that.'
        return { ...base, values: updates, say: [...pre, line, ...after.say], phase: after.phase, asking: after.asking ?? null, readback: after.readback }
      }
      // An option with a space to write in beside it ("Others (Specify) ______"): which one?
      const chosen = updates.find((u) => u.key === def.key)?.value.value
      if (chosen && def.place?.writeIn?.[chosen] && !request.values[def.key]?.value?.startsWith(`${chosen}:`)) {
        return { ...base, values: updates, say: [...pre, said, `Which ${def.label.toLowerCase()} would you like? Please tell me.`], phase: 'ask', asking: { key: def.key, mode: 'ask', detail: chosen } }
      }
      return { ...base, values: updates, say: [...pre, said, ...next.say], phase: next.phase, asking: next.asking, readback: next.readback, nameConfirmed }
    }

    case 'other': {
      const answer = read?.intent === 'yes' || read?.intent === 'story' ? 'yes' : read?.intent === 'no' ? 'no' : yesNo(text)
      if (answer === 'yes' || (complaint && /complain|transaction|debit|transfer|atm/.test(t))) {
        if (!complaint) {
          const next = nextStep(request.values)
          return { ...base, ...next, say: [...pre, 'Of course. Let’s carry on.', ...next.say] }
        }
        return { ...base, say: [...pre, 'Of course. Just tell me what happened, in your own words.'], phase: 'story' }
      }
      if (answer === 'no' || /that'?s all|nothing/.test(t)) {
        return { ...base, say: [...pre, named('No problem{name}. The staff member will help you with that now. Have a lovely day!', request.values)], phase: 'closed' }
      }
      const carryOn = complaint ? 'Do you have a complaint about a transaction?' : `Would you like to carry on with your ${formTitle(form)}?`
      return { ...base, say: [...pre, aiReply ? replyThen(carryOn) : `${carryOn} Please say yes or no.`], phase: 'other' }
    }

    case 'readback': {
      const answer = read ? (read.intent === 'yes' ? 'yes' : read.intent === 'no' ? 'no' : undefined) ?? yesNo(text) : yesNo(text)
      // "That's all", "I'm done": ask plainly, never take it as the confirmation.
      if (DONE.test(t) && !/\b(yes|correct|right|confirm)\b/.test(t)) return { ...base, say: [...pre, 'Just to confirm: is everything on the screen correct?'], phase: 'readback' }
      // "What about the type of transaction?": answer about that detail, don't store it as a value.
      const about = aboutDetail()
      if (about) return about
      if (answer === 'yes' && request.identity?.state === 'needs-review') {
        return { ...base, say: [...pre, 'Before you confirm, the staff member needs to review your name with you. Please bear with them for a moment.'], phase: 'readback' }
      }
      // Nothing is confirmed while a required detail is missing or unsure: ask for it first.
      const gap = answer === 'yes' ? nextStep(request.values) : undefined
      if (gap && !gap.readback) return { ...base, ...gap, say: [...pre, ...gap.say] }
      if (answer === 'yes') {
        const next = isGuest() ? 'In the real service, a staff member would now send this to the bank.' : 'The staff member will now send this to the bank for you.'
        return { ...base, say: [...pre, named(`Thank you for confirming{name}. ${next}`, request.values)], phase: 'confirmed', confirm: true }
      }
      const fix = fixFor(undefined, true)
      if (fix) return applyCorrection(fix, reviewAfter, { fix: true })
      if (answer === 'no') return { ...base, say: [...pre, 'No problem. Which detail would you like to correct?'], phase: 'correct' }
      return { ...base, say: [...pre, aiReply ? replyThen('Is everything correct?') : 'Please say yes if everything is correct, or no if something needs changing.'], phase: 'readback' }
    }

    case 'correct': {
      // After "something is wrong": find which detail(s) from what they say (the AI's reading
      // first), and the new value if they gave it. Never guess the detail.
      const fix = guardVerified((read && aiChanges(read, request.values, undefined, true, form)) || correctionIn(request.values, text, undefined, { assume: true, form }))
      if (fix) return applyCorrection(fix, reviewAfter, { fix: true })
      const about = aboutDetail()
      if (about) return about
      // "No, that's all" (or "yes, that's correct") to "anything else?": now the final confirmation
      // (or what's still missing). A bare "yes" means there is more to change.
      if (DONE.test(t) || yesNo(text) === 'no' || /\b(correct|right|fine|all good|okay now)\b/.test(t)) {
        const step = nextStep(request.values)
        if (!step.readback) return { ...base, ...step }
        // A corrected critical detail is named, so the customer confirms it explicitly.
        const corrected = readbackCard(request.values, form).filter((row) => row.corrected).map((row) => {
          const def = field(form, row.key)!
          const said = sayValue(def, request.values[row.key].value)
          return `the ${row.label.toLowerCase()}${said ? `, now ${said}` : ''}`
        })
        const check = corrected.length ? ` You corrected ${corrected.join(' and ')}.` : ''
        return { ...base, say: [...pre, `Thank you.${check} Is everything on the screen correct now?`], phase: 'readback' }
      }
      if (yesNo(text) === 'yes') return { ...base, say: [...pre, 'Of course. Which detail would you like to correct?'], phase: 'correct' }
      if (aiReply) return { ...base, say: [...pre, replyThen('Which detail would you like to correct?')], phase: 'correct' }
      return { ...base, say: [...pre, 'No problem. Which detail would you like to correct? You can tap it below, or say it, like “the email”.'], phase: 'correct' }
    }

    default:
      return { ...base, say: [...pre, 'Please bear with me a moment. The staff member is just finishing a step.'], phase: request.phase, asking: request.asking }
  }
}

/** Said after a correction during the review, instead of reading everything again. */
const REVIEW_UPDATED = 'The review on your screen has been updated. Is there anything else you’d like to change?'
/** "That's all", "I'm done", "nothing else". */
const DONE = /\b(that(?:'|’)?s all|that is all|i(?:'|’)?m done|i am done|that(?:'|’)?s it|nothing else|no more|no other|no changes?|finished)\b/
/** A question about a detail: "What about …?", "Did you add …?", "… ?". */
const ABOUT = /^\s*(what about|how about|and the|did you (get|add|include|put)|have you (got|added))\b|\?\s*$/

/** Buttons offered when the customer says something is wrong. Tapping one says its label. */
const CORRECTABLE: { label: string }[] = [
  { label: 'Name' },
  { label: 'Phone number' },
  { label: 'Account number' },
  { label: 'Amount' },
  { label: 'Date' },
  { label: 'Address' },
  { label: 'Email' },
  { label: 'What happened' },
]

/** The buttons for "something is wrong": the complaint form's own, or the first details of any other form. */
function correctable(form: Workflow): string[] {
  if (isComplaint(form)) return CORRECTABLE.map((c) => c.label)
  return form.fields.filter((f) => f.route !== 'staff-only' && !f.inferred).slice(0, 8).map((f) => f.label)
}

/** What the customer is about to say, so listening can be patient (spelled details) and well primed. */
export type Expect = 'email' | 'phone' | 'account' | 'name' | 'address' | 'reference' | 'general'
export type ListenHint = { expect: Expect; patient: boolean; names: string[]; topic: 'complaint' | 'form' }

const EXPECT_FOR: Record<string, Expect> = {
  email: 'email',
  phone: 'phone',
  accountNumber: 'account',
  customerName: 'name',
  address: 'address',
  txnRef: 'reference',
}

/** For details on other forms, by kind. */
const EXPECT_BY_KIND: Partial<Record<FieldDef['kind'], Expect>> = {
  email: 'email',
  phone: 'phone',
  account: 'account',
  address: 'address',
  reference: 'reference',
}

export function listeningHint(request: AssistedRequest): ListenHint {
  const key = request.phase === 'name' ? 'customerName' : request.phase === 'ask' ? request.asking?.key : undefined
  const def = key ? field(formOf(request), key) : undefined
  const expect = (key && EXPECT_FOR[key]) || (def && EXPECT_BY_KIND[def.kind]) || 'general'
  return {
    expect,
    // People pause while spelling an email or a name, or reading out digits: wait longer before
    // stopping. (The first time a name is asked, people just say it.)
    patient: expect !== 'general' && !(expect === 'name' && request.phase === 'name'),
    // Emails often contain the customer's name, and the name helps the transcriber spell it.
    names: request.values.customerName?.value ? [request.values.customerName.value] : [],
    // What the conversation is about, so listening is primed for it.
    topic: isComplaint(formOf(request)) ? 'complaint' : 'form',
  }
}

/** Quick replies the customer can tap, for the current question. */
export function quickReplies(request: AssistedRequest): string[] {
  switch (request.phase) {
    case 'greet':
      return ['Speak', 'Type', 'Staff will type for me', 'I’d rather use the paper form']
    case 'readback':
      return ['Yes, that’s correct', 'No, something is wrong']
    case 'correct':
      return ['No, that’s all', ...correctable(formOf(request))]
    case 'other':
      return [isComplaint(formOf(request)) ? 'Yes, I have a complaint' : 'Yes, let’s carry on', 'No, that’s all']
    case 'ask': {
      if (!request.asking) return []
      if (request.asking.mode === 'check') return ['Yes', 'No']
      const def = field(formOf(request), request.asking.key)
      if (!def) return []
      if (def.options) return def.options
      return def.required ? [] : ['I don’t have one']
    }
    default:
      return []
  }
}

/** The customer's turn is expected (so the input is enabled). */
export const awaitingCustomer = (phase: Phase) => ['greet', 'name', 'identity', 'story', 'ask', 'other', 'readback', 'correct'].includes(phase)

/** The microphone may listen. Never during the bank's identity check: that is the bank's secure
 *  process, and nothing said at the counter then should be recorded. The customer can still type. */
export const micAllowed = (phase: Phase) => awaitingCustomer(phase) && phase !== 'identity'

/** The customer wants something this form doesn't cover: say so kindly, and offer to carry on. */
function offerOther(label: string, values: Values, form: Workflow): Pick<Turn, 'say' | 'phase' | 'otherService' | 'asking'> {
  if (!isComplaint(form)) {
    return {
      say: [
        named(`I understand you’d like to ${label}{name}. I can only help with the ${formTitle(form)} here, but the staff member will help you with that.`, values),
        `Would you like to carry on with your ${formTitle(form)}?`,
      ],
      phase: 'other',
      asking: null,
      otherService: label,
    }
  }
  return {
    say: [
      named(`I understand you’d like to ${label}{name}. I can only help with transaction complaints for now, but the staff member will help you with that.`, values),
      'Do you also have a complaint about a transaction?',
    ],
    phase: 'other',
    asking: null,
    otherService: label,
  }
}
