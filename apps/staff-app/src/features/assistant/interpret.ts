// Asks the AI what the customer's message means (see server/understand.ts). It only interprets:
// `respond()` in agent.ts checks every value it returns and decides what Assisa says. If the AI is
// switched off, not set up, offline or slow, this returns nothing and Assisa uses her own rules.

import { useSyncExternalStore } from 'react'
import { formOf, isComplaint } from '../../data/forms'
import type { AssistedRequest } from '../../types'
import { getVoiceSettings } from '../voice/settings'
import { voiceState } from '../voice/tts/cloudTts'
import { digitWords, redact } from './understand'
import { guestHeaders } from '../guest/guest'
import { bankPrivacyMode } from '../privacy/bankMode'

export type Intent = 'answer' | 'correction' | 'add_detail' | 'story' | 'decline' | 'yes' | 'no' | 'other_service' | 'question' | 'smalltalk' | 'off_topic' | 'unclear'

export type Interpretation = {
  intent: Intent
  /** Values as the customer said them, for any field. */
  details: { field: string; value: string; is_correction: boolean }[]
  /** Fields to ask for: said to be wrong without the right value, or offered but not yet said. */
  ask_for: string[]
  /** Optional fields the customer doesn't have. */
  declined: string[]
  /** The customer's full account of what happened so far, if this message added to it. */
  story: string | null
  other_service: string | null
  /** What Assisa could say when the message isn't a plain answer. Checked before use (agent.ts). */
  reply?: string | null
}

/** Phases where the customer says something free-form worth understanding. */
const PHASES = new Set(['name', 'identity', 'story', 'ask', 'other', 'readback', 'correct'])

/** Should this message go to the AI? Not while the service is resting after a failure (below): her
 *  own rules answer at once, without the wait. Never in Bank Privacy Mode (features/privacy/
 *  bankMode.ts): there a customer's words are not sent to a model at all, redacted or not, and her
 *  own rules do all the understanding (the server refuses it too: server/bankPrivacy.ts). */
export function wantsAI(request: AssistedRequest) {
  return !bankPrivacyMode() && getVoiceSettings().understand === 'ai' && voiceState.get().configured?.openai !== false && PHASES.has(request.phase) && !understandingRests()
}

// ── When the service can't be reached ──
// On a dead or slow connection every answer used to wait the full 11 seconds before Assisa's own
// rules took over, again and again, for the whole conversation (audit, 25 Nov 2026). Now one failure
// is enough: the service rests for a short while, and meanwhile her rules answer straight away, so
// the conversation stays usable offline. When the rest is over it is tried again, with less
// patience than the first time; if it fails again it rests for longer, and the first answer that
// comes back puts everything as it was. A tablet that knows it is offline doesn't wait at all.

/** How long an answer is waited for: the usual wait, and the shorter one after a failure. */
export const UNDERSTAND_WAIT_MS = 11000
export const UNDERSTAND_RETRY_WAIT_MS = 5000
/** How long the service rests after each failure in a row: half a minute, then longer, five minutes at most. */
export const UNDERSTAND_REST_MS = [30_000, 60_000, 120_000, 300_000]

let failures = 0
let restsUntil = 0

/** The service failed a moment ago and is resting: Assisa's own rules read the message meanwhile. */
export const understandingRests = (now = Date.now()) => now < restsUntil

function rest() {
  restsUntil = Date.now() + UNDERSTAND_REST_MS[Math.min(failures, UNDERSTAND_REST_MS.length - 1)]
  failures++
}

/** An answer came back: the service is as it was (also for tests: nothing has failed). */
export function understandingBack() {
  failures = 0
  restsUntil = 0
}

/** The browser says it has no connection (when it says so, it is right). */
const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false

/** Whether the AI is actually understanding, shown to staff, so a failure never goes unnoticed. */
export type AIStatus = { state: 'unknown' | 'working' | 'practice' | 'failed'; detail?: string }
let status: AIStatus = { state: 'unknown' }
const listeners = new Set<() => void>()
function setStatus(next: AIStatus) {
  status = next
  listeners.forEach((l) => l())
}
export function useAIStatus(): AIStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => status,
  )
}

const isInterpretation = (x: unknown): x is Interpretation => {
  const i = x as Interpretation
  return !!i && typeof i.intent === 'string' && Array.isArray(i.details) && Array.isArray(i.ask_for) && Array.isArray(i.declined)
}

// ── What the AI is allowed to see (data minimisation) ──
// It needs the meaning of the message, not the customer's numbers. Long runs of digits (phone and
// account numbers, references) are hidden from it: Assisa's own rules read those on the laptop.
// It sees the name (to fix a spelling) and the complaint details, and only that the other personal
// details have been given, never what they are.
const NUMBER = /(?:\+?\d[\s-]?){7,}\d/g
export const hideNumbers = (text: string) => digitWords(text).replace(NUMBER, '[number]')
const PRIVATE_KEYS = new Set(['phone', 'accountNumber', 'email', 'address', 'txnRef'])
/** On any form, these kinds of detail are private too. */
const PRIVATE_KINDS = new Set(['phone', 'account', 'email', 'address', 'reference'])

/** Exactly what is sent to the AI for this message (exported for tests). */
export function aiPayload(request: AssistedRequest, raw: string) {
  // Redacted here too, before anything leaves the laptop; then numbers hidden.
  const text = hideNumbers(redact(raw).text)
  const known: Record<string, string> = {}
  const form = formOf(request)
  // Details staff add from the bank's records are never sent.
  const shared = form.fields.filter((f) => f.route !== 'staff-only')
  for (const [key, v] of Object.entries(request.values)) {
    const def = shared.find((f) => f.key === key)
    if (key === 'description' || !def) continue
    if (v.skipped) known[key] = '(not provided)'
    else if (v.value) known[key] = PRIVATE_KEYS.has(key) || PRIVATE_KINDS.has(def.kind) ? '(given)' : v.value
  }
  const context = {
    phase: request.phase,
    asking: request.asking ? { key: request.asking.key, mode: request.asking.mode } : null,
    assistant: request.chat.filter((m) => m.from === 'assistant' && !m.readback).slice(-3).map((m) => hideNumbers(m.text)),
    known,
    story: request.values.description?.value ?? '',
    fields: shared.map((f) => ({ key: f.key, label: f.label, kind: f.kind, options: f.options, required: f.required })),
    // Which form, so replies fit it (the complaint form is the default and isn't named).
    ...(isComplaint(form) ? {} : { form: form.name }),
    // The conversation's language, so a suggested reply comes in it (English isn't named).
    ...(request.language === 'pcm' ? { language: 'pcm' } : {}),
  }
  return { context, text }
}

export async function interpret(request: AssistedRequest, raw: string): Promise<Interpretation | undefined> {
  // Bank Privacy Mode: nothing is sent. Her own rules read the message.
  if (bankPrivacyMode()) return undefined
  // Resting after a failure: nothing is sent and nothing is waited for.
  if (understandingRests()) return undefined
  if (offline()) {
    rest()
    setStatus({ state: 'failed', detail: 'no connection' })
    return undefined
  }
  const { context, text } = aiPayload(request, raw)
  try {
    const res = await fetch('/api/understand', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...guestHeaders() },
      body: JSON.stringify({ context, text }),
      signal: AbortSignal.timeout(failures ? UNDERSTAND_RETRY_WAIT_MS : UNDERSTAND_WAIT_MS),
    })
    const data = (await res.json().catch(() => ({}))) as { ai?: unknown; mock?: boolean; status?: number; detail?: string; error?: string }
    if (!res.ok) {
      // Refused or broken (a limit reached, no credit, the service down): asking again with the
      // next answer would only fail again, so it rests too.
      rest()
      setStatus({ state: 'failed', detail: `${data.status || res.status}: ${(data.detail || data.error || 'no answer').slice(0, 180)}` })
      return undefined
    }
    // The server answered: the connection is fine.
    understandingBack()
    if (data.mock) {
      setStatus({ state: 'practice' })
      return undefined
    }
    if (!isInterpretation(data.ai)) {
      setStatus({ state: 'failed', detail: 'the answer could not be read' })
      return undefined
    }
    setStatus({ state: 'working' })
    return data.ai
  } catch {
    rest()
    setStatus({ state: 'failed', detail: 'no reply in time (offline or slow)' })
    return undefined
  }
}
