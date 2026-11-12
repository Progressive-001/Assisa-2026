// "Try the demo" is the branch kiosk (Design B) in demo mode: no staff sign-in, made-up situations,
// nothing saved, and the visitor plays the bank's staff member too, for the ID check and the refund.
// Pure helpers here; the screen is ui/screens/KioskB.tsx with `demo`.

import type { AssistedRequest, Phase } from '../../types'
import type { Spoken } from '../kiosk/spokenChoice'
import { mayInvestigate } from '../case/caseWords'
import { linesFor, type Language } from '../language/lines'
import type { DemoFacts } from './feedback'
import { GUEST_LIMITS } from './guest'
import { SCENARIOS, titleFor, type Scenario } from './scenarios'

export const DEMO_LIMIT_MS = GUEST_LIMITS.minutes * 60 * 1000

/** The four situations, then "Use my own words": as the kiosk shows them, says them, and hears them. */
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

type Detail = Scenario['details'][number]
/** The form field each made-up detail answers. */
const DETAIL_FIELD: Record<Detail['label'], string> = { Name: 'customerName', Phone: 'phone', Account: 'accountNumber', Address: 'address' }

/** The made-up detail Assisa is asking for now, to tap as the answer. */
export function askedDetail(r: AssistedRequest, s: Scenario): Detail | undefined {
  if (r.pending) return undefined
  const key = r.phase === 'name' ? 'customerName' : r.phase === 'ask' && r.asking?.mode === 'ask' ? r.asking.key : undefined
  return key ? s.details.find((d) => DETAIL_FIELD[d.label] === key) : undefined
}

/** What a tapped detail sends, as if typed. */
export const answerFor = (d: Detail) => (d.label === 'Name' ? `My name is ${d.value}` : d.value)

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

/** The demo's limits on screen, counted from the visitor's first message: 5 minutes or 15 messages. */
export function demoLimits(r: AssistedRequest | undefined, now: number) {
  const sent = r?.chat.filter((m) => m.from === 'customer') ?? []
  const startedAt = sent[0]?.at
  const msLeft = startedAt ? Math.max(0, DEMO_LIMIT_MS - (now - startedAt)) : DEMO_LIMIT_MS
  const messagesLeft = Math.max(0, GUEST_LIMITS.messages - sent.length)
  const finished = r?.phase === 'confirmed' || r?.phase === 'closed'
  const out = !finished && (msLeft === 0 || messagesLeft === 0)
  const lastAt = sent.at(-1)?.at ?? startedAt ?? now
  const taken = startedAt ? Math.min(DEMO_LIMIT_MS, lastAt - startedAt) : 0
  return { sent: sent.length, startedAt, msLeft, messagesLeft, finished, out, taken }
}

/** "4:05" */
export const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`

/** What goes with the visitor's feedback: how the demo went, in counts (nothing they said). */
export function demoFacts(r: AssistedRequest | undefined, scenario: Scenario | null | undefined, lang: Language, now: number): DemoFacts {
  const l = demoLimits(r, now)
  return {
    ended: l.finished ? 'finished' : l.msLeft === 0 ? 'time' : l.messagesLeft === 0 ? 'messages' : 'early',
    details: r ? Object.entries(r.values).filter(([k, v]) => k !== 'description' && v.value).length : 0,
    messages: l.sent,
    seconds: Math.round(l.taken / 1000),
    situation: `${scenario?.title ?? 'Their own situation'} (kiosk${lang === 'pcm' ? ', in Pidgin' : ''})`,
  }
}
