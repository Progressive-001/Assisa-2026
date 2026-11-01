// Asks the AI what the customer's message means (see server/understand.ts). It only interprets:
// `respond()` in agent.ts checks every value it returns and decides what Assisa says. If the AI is
// switched off, not set up, offline or slow, this returns nothing and Assisa uses her own rules.

import { WORKFLOW } from '../../data/workflow'
import type { AssistedRequest } from '../../types'
import { getVoiceSettings } from '../voice/settings'
import { voiceState } from '../voice/tts/cloudTts'
import { redact } from './understand'

export type Intent = 'answer' | 'correction' | 'add_detail' | 'story' | 'decline' | 'yes' | 'no' | 'other_service' | 'question' | 'smalltalk' | 'unclear'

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
}

/** Phases where the customer says something free-form worth understanding. */
const PHASES = new Set(['name', 'identity', 'story', 'ask', 'other', 'readback', 'correct'])

/** Should this message go to the AI? */
export function wantsAI(request: AssistedRequest) {
  return getVoiceSettings().understand === 'ai' && voiceState.get().configured?.openai !== false && PHASES.has(request.phase)
}

const isInterpretation = (x: unknown): x is Interpretation => {
  const i = x as Interpretation
  return !!i && typeof i.intent === 'string' && Array.isArray(i.details) && Array.isArray(i.ask_for) && Array.isArray(i.declined)
}

export async function interpret(request: AssistedRequest, raw: string): Promise<Interpretation | undefined> {
  // Redacted here too, before anything leaves the laptop.
  const text = redact(raw).text
  const known: Record<string, string> = {}
  for (const [key, v] of Object.entries(request.values)) {
    if (key === 'description') continue
    if (v.skipped) known[key] = '(not provided)'
    else if (v.value) known[key] = v.value
  }
  const context = {
    phase: request.phase,
    asking: request.asking ? { key: request.asking.key, mode: request.asking.mode } : null,
    assistant: request.chat.filter((m) => m.from === 'assistant' && !m.readback).slice(-3).map((m) => m.text),
    known,
    story: request.values.description?.value ?? '',
    fields: WORKFLOW.fields.map((f) => ({ key: f.key, label: f.label, kind: f.kind, options: f.options, required: f.required })),
  }
  try {
    const res = await fetch('/api/understand', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ context, text }),
      signal: AbortSignal.timeout(9000),
    })
    if (!res.ok) return undefined
    const { ai } = (await res.json()) as { ai?: unknown }
    return isInterpretation(ai) ? ai : undefined
  } catch {
    return undefined
  }
}
