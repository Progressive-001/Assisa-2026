// "Try the demo" is the branch kiosk (Design B) in demo mode: no staff sign-in, made-up situations,
// nothing saved, and the visitor plays the bank's staff member too, for the ID check and the refund.
// Pure helpers here; the screen is ui/screens/KioskB.tsx with `demo`.

import type { AssistedRequest, Phase } from '../../types'
import { COMPLAINT_WORDS, type Spoken } from '../kiosk/spokenChoice'
import { mayInvestigate } from '../case/caseWords'
import { linesFor, type Language } from '../language/lines'
import type { DemoFacts } from './feedback'
import type { FieldDef, Workflow } from '../../types'
import { GUEST_LIMITS } from './guest'
import { SCENARIOS, titleFor, type Scenario } from './scenarios'
import { asksAhead } from '../assistant/answers'

export const DEMO_LIMIT_MS = GUEST_LIMITS.idleMinutes * 60 * 1000
/** The demo's limits: the usual ones, or a longer form's (demoForms.ts). */
export type DemoLimits = { messages: number; ms: number }
const USUAL: DemoLimits = { messages: GUEST_LIMITS.messages, ms: DEMO_LIMIT_MS }

/** The demo's first question, what they came for: a money problem, or one of the bank's own forms
 *  (by its name). As the kiosk shows them, says them, and hears them. */
/** Words for "upload my own form": what a visitor would say, so the box can be asked for by voice
 *  as well as tapped. */
export const OWN_FORM_WORDS = ['upload', 'own', 'document', 'paper', 'scan', 'attach']

export function cameForChoices(lang: Language, forms: Workflow[] = []): Spoken[] {
  return [{ label: linesFor(lang).demoMoneyTitle, words: COMPLAINT_WORDS }, ...forms.map((f) => ({ label: f.name, words: [] }))]
}

/** The same choices, with the demo's upload box as the last one: so "upload my own form" spoken
 *  opens it, rather than falling through to "Sorry, I didn't catch that". */
export function cameForChoicesWithUpload(lang: Language, forms: Workflow[] = []): Spoken[] {
  return [...cameForChoices(lang, forms), { label: linesFor(lang).demoOwnFormTitle, words: OWN_FORM_WORDS }]
}

/** Its second, for a money problem: the four situations, then "Use my own words". */
export function situationChoices(lang: Language): Spoken[] {
  const T = linesFor(lang)
  return [...SCENARIOS.map((s) => ({ label: titleFor(s, lang), words: s.words })), { label: T.demoOwnTitle, words: T.demoOwnWords }]
}

/** The situation at a choice's place; null for "Use my own words". */
export const situationAt = (i: number): Scenario | null => SCENARIOS[i] ?? null

/** How far demos get, counted on the server (no content): hello, explain, check, done. */
export const DEMO_STEPS = ['hello', 'explain', 'check', 'done'] as const
export type DemoStep = (typeof DEMO_STEPS)[number]

/** Where a conversation is, as one of the counted steps (its place in DEMO_STEPS). */
export const demoStepOf = (phase: Phase): number =>
  ['greet', 'name', 'identity'].includes(phase) ? 0 : ['readback', 'correct'].includes(phase) ? 2 : ['confirmed', 'closed'].includes(phase) ? 3 : 1

/** Note that a demo reached a step (counts only). Never holds the demo up. */
export function noteStep(demo: string, step: DemoStep) {
  void fetch('/api/demo/step', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ demo, step }), keepalive: true }).catch(() => {})
}

/** A random id for one demo (nothing personal), for the step counts and the cost per conversation. */
export const newDemoId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : 'demo-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)

type Named = 'Name' | 'Phone' | 'Account' | 'Address' | 'Email' | 'Date' | 'Amount'
/** A made-up answer to tap: a situation's own detail (named), or one for a form's box (`key`). */
export type Detail = { label: Named; value: string; key?: undefined } | { label: string; value: string; key: string }
/** The form field each made-up detail answers. */
const DETAIL_FIELD: Record<Named, string> = { Name: 'customerName', Phone: 'phone', Account: 'accountNumber', Address: 'address', Email: 'email', Date: 'txnDate', Amount: 'amount' }
const fieldOf = (d: Detail) => d.key ?? DETAIL_FIELD[d.label as Named]

/**
 * Everything made up about a situation that Assisa may ask for: the person's details, then when it
 * happened and how much. A visitor who taps the situation's own sentence never hears those last two
 * questions (the sentence answers them). One who types their own sentence instead is asked them, and
 * used to be left to invent an amount and a day: the made-up answer was offered for the person's
 * details only (seen on /try, 26 Nov 2026).
 */
export const madeUpDetails = (s: Scenario): Detail[] => [...s.details, { label: 'Date', value: s.when }, { label: 'Amount', value: s.amount }]

/** The made-up detail Assisa is asking for now, to tap as the answer (a situation's, or the made-up
 *  person's on one of the bank's forms). */
export function askedDetail(r: AssistedRequest, from: Scenario | readonly Detail[]): Detail | undefined {
  if (r.pending) return undefined
  const key = r.phase === 'name' ? 'customerName' : r.phase === 'ask' && r.asking?.mode === 'ask' ? r.asking.key : undefined
  const details = 'details' in from ? madeUpDetails(from) : from
  return key ? details.find((d) => fieldOf(d) === key) : undefined
}

/** What a tapped detail sends, as if typed. */
export const answerFor = (d: Detail) => (fieldOf(d) === 'customerName' ? `My name is ${d.value}` : d.value)

/** The made-up person on a form's questions: the same one on every form. */
const PERSON = { name: 'Kehinde Ogundeyi', phone: '0803 123 4567', email: 'kehinde.ogundeyi@example.com', address: '12 Allen Avenue, Ikeja, Lagos', account: '0123456789' }

/** A sensible made-up answer for one box of a form, by what it asks: its kind, then its label. */
function madeUpValue(def: FieldDef): string | undefined {
  const label = def.label.toLowerCase()
  switch (def.kind) {
    case 'phone':
      return PERSON.phone
    case 'email':
      return PERSON.email
    case 'address':
      return PERSON.address
    case 'account':
      return PERSON.account
    case 'money':
      return '5,000 naira'
    case 'date':
      return /birth|\bdob\b/.test(label) ? '12 March 1990' : asksAhead(def) ? 'next Friday' : 'today'
    case 'reference':
      return 'KO-1024'
    case 'choice':
      // Its own options are under the question, to tap: nothing more is offered.
      return undefined
    case 'longtext':
      return /item|order|goods|product/.test(label) ? '2 bags of rice' : 'Please call me before delivery.'
  }
  if (/\b(city|town)\b/.test(label)) return 'Ikeja'
  if (/state of origin/.test(label)) return 'Ogun'
  if (/\bstate\b/.test(label)) return 'Lagos'
  if (/\b(zip|postal|post code|postcode)\b/.test(label)) return '100271'
  if (/\bcountry\b/.test(label)) return 'Nigeria'
  if (/nationality/.test(label)) return 'Nigerian'
  if (/\b(lga|local government)\b/.test(label)) return 'Ikeja'
  if (/occupation|profession|\bjob\b/.test(label)) return 'Trader'
  if (/employer|company|business|workplace/.test(label)) return 'Kehinde Stores'
  if (/\b(qty|quantity|how many|number of)\b/.test(label)) return '2'
  if (/\b(item|product|goods|description)\b/.test(label)) return 'Bag of rice'
  if (/note|comment|remark|instruction/.test(label)) return 'Please call me before delivery.'
  if (/purpose|reason/.test(label)) return 'Personal use'
  if (/\bname\b/.test(label)) return 'Adaeze Ogundeyi'
  return 'Not applicable'
}

/**
 * A made-up answer for every question a form asks (a visitor's own form, or one of the bank's), so
 * each one has an answer to tap, not only the name, phone and address (on /try, 27 Nov 2026, "What
 * is your city?" had nothing to tap after questions that did). A question answered by tapping one
 * of its own options has those instead.
 */
export function madeUpForForm(form: Workflow): Detail[] {
  const out: Detail[] = [{ label: 'Name', value: PERSON.name }]
  for (const def of form.fields) {
    if (def.key === 'customerName' || def.route === 'staff-only') continue
    const value = madeUpValue(def)
    if (value) out.push({ label: def.label, value, key: def.key })
  }
  return out
}

/** Digits one by one, for a voice to say ("0 1 2 3…", never "one hundred and twenty-three million"). */
export const oneByOne = (digits: string) => digits.replace(/\D/g, '').split('').join(' ')

/** What the bank's side is for once the customer has confirmed: a refund to approve, Assisa's case to
 *  see, or the form to print (she didn't look into it). Nothing while she is still looking into it. */
export type BankNeed = 'approve' | 'case' | 'form'
export function bankNeed(r: AssistedRequest): BankNeed | undefined {
  if (r.phase !== 'confirmed') return undefined
  const c = r.caseFile
  if (c) return c.state === 'checking' ? undefined : c.state === 'approval' ? 'approve' : 'case'
  // Confirmed, and about to be looked into (the case starts in the same moment).
  return mayInvestigate(r) ? undefined : 'form'
}

/** The staff member's part is done: the ID checked, and any refund decided. */
export const bankDone = (r: AssistedRequest) => r.identity.state === 'verified' && r.caseFile?.state !== 'approval'

/**
 * The demo's limits on screen: how many answers are left, and whether the tab has been forgotten.
 *
 * It used to count down from the visitor's first message (5 minutes), which ended the demo for
 * anyone still reading, spelling a name, thinking, or on a phone in a loud room — measured, a full
 * demo takes about 7.7 minutes, so the clock was ending more demos than the work was. Now the only
 * thing that ends a demo early is the allowance of answers being spent (`messages`), or the tab
 * sitting untouched for `ms` — counted from the last thing the *visitor* did, not from the start, so
 * someone still talking is never cut off. `msLeft` is kept for the pill on screen (it shows a clock
 * only when it is close); nothing counts down while they are working.
 */
export function demoLimits(r: AssistedRequest | undefined, now: number, limits: DemoLimits = USUAL, spent = 0) {
  const sent = r?.chat.filter((m) => m.from === 'customer') ?? []
  const startedAt = sent[0]?.at
  // `spent` is what earlier visits already used (features/guest/spent.ts). Without it the allowance
  // lived only in this conversation, so a reload handed the visitor a fresh pair: a limit that only
  // holds while the page is open is not a limit.
  const messagesLeft = Math.max(0, limits.messages - spent - sent.length)
  const finished = r?.phase === 'confirmed' || r?.phase === 'closed'
  // Since they last did anything (their last answer, or the start): a forgotten tab, never a slow reader.
  const lastAt = sent.at(-1)?.at ?? startedAt
  const msLeft = startedAt ? Math.max(0, limits.ms - (now - (lastAt ?? startedAt))) : limits.ms
  const out = !finished && (msLeft === 0 || messagesLeft === 0)
  const taken = startedAt ? Math.min(limits.ms, (lastAt ?? now) - startedAt) : 0
  return { sent: sent.length, startedAt, msLeft, messagesLeft, finished, out, taken, limitMs: limits.ms, spent }
}

/** "4:05" */
export const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`

/** What goes with the visitor's feedback: how the demo went, in counts (nothing they said). */
export function demoFacts(r: AssistedRequest | undefined, scenario: Scenario | null | undefined, lang: Language, now: number, form?: { name: string; limits: DemoLimits }): DemoFacts {
  const l = demoLimits(r, now, form?.limits)
  return {
    // 'time' now only means the tab was left untouched long enough to be reclaimed, not that a
    // visitor ran out of clock: kept as its own label so the two can never be read as one.
    ended: l.finished ? 'finished' : l.msLeft === 0 ? 'time' : l.messagesLeft === 0 ? 'messages' : 'early',
    details: r ? Object.entries(r.values).filter(([k, v]) => k !== 'description' && v.value).length : 0,
    messages: l.sent,
    seconds: Math.round(l.taken / 1000),
    situation: `${form ? `The bank’s form: ${form.name}` : (scenario?.title ?? 'Their own situation')} (kiosk${lang === 'pcm' ? ', in Pidgin' : ''})`,
  }
}
