// Bank Privacy Mode's conversation path, the browser's side (the server's: server/converse.ts).
//
// Her own rules read every answer and say her fixed lines. When they can't (an off-topic question,
// a worry, "what happens next?", a box on an uploaded form the customer doesn't understand), a reply
// in her words is asked for, so she is never stuck repeating "Sorry, I didn't get that":
//   · only the DE-IDENTIFIED sentence leaves (privacy/deidentify.ts): the customer's name, every
//     detail they gave, and anything that looks like a phone, email, address, account, reference,
//     amount, date or long number become placeholders, here first and again on the server;
//   · with it, the form's field labels and questions and each one's state (never a value), and the
//     question she is asking now. Any form: the bank's, or one the customer uploaded;
//   · the reply only PHRASES: it can't set or change a detail. It goes to her rules as words to say
//     (agent.ts, `aiReply`), checked again here; she still asks her own question after it.
// A reply the server checked comes back signed; it is the only kind of line, besides her approved
// fixed ones, that her voice may say in this mode (useVoice.ts, server/voiceProxy.ts). It is never
// kept: not in the browser's cache, and not on the server.

import { field, formOf } from '../../data/forms'
import type { AssistedRequest, FieldDef } from '../../types'
import { checkReply, deidentify, type Known } from '../privacy/deidentify'
import { privateRepliesOn } from '../privacy/bankMode'
import { fieldState } from '../request/fields'
import type { Interpretation } from './interpret'
import type { Turn } from './agent'

/** The placeholder a detail of each kind becomes. Anything else the customer gave (on an uploaded
 *  form, a school's or a hospital's name) becomes [DETAIL]. */
const AS: Partial<Record<FieldDef['kind'], string>> = { phone: '[PHONE]', email: '[EMAIL]', address: '[ADDRESS]', account: '[ACCOUNT]', reference: '[REFERENCE]', money: '[AMOUNT]', date: '[DATE]' }

/** Phases where a reply in her words can help. */
const PHASES = new Set(['name', 'story', 'ask', 'other', 'readback', 'correct'])

/** What she knows of this customer, to take out of what they say. */
export function knownOf(request: AssistedRequest): Known {
  const form = formOf(request)
  const names: string[] = []
  const values: { value: string; as: string }[] = []
  for (const [key, v] of Object.entries(request.values)) {
    const def = field(form, key)
    if (!def || !v.value || def.kind === 'choice' || def.kind === 'longtext') continue
    if (key === 'customerName' || /\bname\b/i.test(def.label)) names.push(v.value)
    else values.push({ value: v.value, as: AS[def.kind] ?? '[DETAIL]' })
  }
  return { names, values }
}

const STATE: Record<ReturnType<typeof fieldState>, string> = { Captured: 'captured', 'Needs confirmation': 'needs confirmation', Confirmed: 'confirmed', Corrected: 'corrected', Missing: 'missing' }

/** Exactly what is sent (exported for tests): no value of the customer's, only placeholders. */
export function conversePayload(request: AssistedRequest, raw: string) {
  const form = formOf(request)
  const pcm = request.language === 'pcm'
  const question = (def: FieldDef) => (pcm ? def.pcm?.question : undefined) ?? def.question ?? ''
  const shared = form.fields.filter((f) => f.route !== 'staff-only' && f.key !== 'description')
  const asked = request.asking ? field(form, request.asking.key) : undefined
  return {
    sentence: deidentify(raw, knownOf(request)),
    form: {
      name: form.name,
      fields: shared.map((f) => ({ label: f.label, question: question(f), state: STATE[fieldState(request.values[f.key])] })),
    },
    asking: asked ? { label: asked.label, question: question(asked) } : null,
    language: pcm ? 'pcm' : 'en',
  }
}

/** Replies the server signed, by their words: the voice may say these (useVoice.ts). Forgotten as
 *  soon as there are more than a few: they are never kept. */
const signed = new Map<string, string>()
export const signedReplies = (text: string) => [...signed].filter(([reply]) => text.includes(reply)).map(([reply, token]) => ({ text: reply, token }))
function remember(reply: string, token: string) {
  if (signed.size >= 8) signed.delete(signed.keys().next().value!)
  signed.set(reply, token)
}

/** Did her rules do nothing with this message (no detail, no step on, only "say it again")? Then
 *  a reply in her words may help. */
export function tookNothing(request: AssistedRequest, turn: Turn): boolean {
  return (
    PHASES.has(request.phase) &&
    !turn.values?.length &&
    turn.phase === request.phase &&
    turn.asking?.key === request.asking?.key &&
    !turn.narrative &&
    !turn.notice &&
    !turn.otherService &&
    !turn.confirm &&
    !turn.removed &&
    !turn.staffCheck
  )
}

/** Should this message get a reply in her words? Bank Privacy Mode with the path on, only. */
export const wantsReply = (request: AssistedRequest, turn: Turn) => privateRepliesOn() && tookNothing(request, turn)

/** A reply in her words for this message, as an interpretation that sets nothing: only `reply`.
 *  Undefined (offline, slow, refused, or a reply that failed the checks): her fixed line. */
export async function replyFor(request: AssistedRequest, raw: string, send: typeof fetch = fetch): Promise<Interpretation | undefined> {
  try {
    const res = await send('/api/converse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(conversePayload(request, raw)),
      signal: AbortSignal.timeout(9000),
    })
    if (!res.ok) return undefined
    const data = (await res.json().catch(() => ({}))) as { reply?: unknown; token?: unknown }
    const reply = checkReply(data.reply)
    if (!reply || reply !== data.reply || typeof data.token !== 'string') return undefined
    remember(reply, data.token)
    return { intent: 'unclear', details: [], ask_for: [], declined: [], story: null, other_service: null, reply }
  } catch {
    return undefined
  }
}
