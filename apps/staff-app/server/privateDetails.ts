// What a model may be sent of a conversation: checked here, on the server, whatever the browser did.
//
// The browser removes private details before it asks (src/features/assistant/interpret.ts), but a
// browser can be changed, or be an old copy: so nothing it sends is passed on as it came. Every text
// bound for the understanding model is rebuilt here with the browser's own removal rules
// (src/features/assistant/understand.ts, through src/features/privacy/removal.js):
//   · BVN, NIN, card numbers, PINs, OTPs, card security codes and passwords are taken out, written
//     as digits or said as words;
//   · long numbers (phone and account numbers, references) become "[number]";
//   · a private detail Assisa already has (phone, account number, email, home address, reference)
//     is sent only as "(given)";
//   · anything the model has no use for is left out.
// A browser that already did all this is sent on unchanged (tests/privacy/serverRemoval.test.ts).
//
// Still sent, because the model needs it to follow the conversation: the customer's name, the
// complaint's details (amount, day, what happened), an email or address in the message being read,
// and the customer's own account of what happened (with the first group above taken out).

import { digitWords, redact } from '../src/features/privacy/removal.js'

/** A run of eight or more digits, however it is spaced: the same as the browser's (interpret.ts). */
const LONG_NUMBER = /(?:\+?\d[\s-]?){7,}\d/g
/** Long numbers hidden, said as words or written: the same as the browser's `hideNumbers`. */
export const hideNumbers = (text: string) => digitWords(text).replace(LONG_NUMBER, '[number]')

/** Details that are private whatever the form: the same as the browser's (interpret.ts). */
const PRIVATE_KEYS = new Set(['phone', 'accountNumber', 'email', 'address', 'txnRef'])
const PRIVATE_KINDS = new Set(['phone', 'account', 'email', 'address', 'reference'])
const GIVEN = '(given)'
const NOT_PROVIDED = '(not provided)'

const plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

/** What somebody said or wrote: secrets and identity numbers out, long numbers hidden. */
const said = (text: string) => hideNumbers(redact(text).text)
/** Is there anything in it that must not be sent? */
const hasPrivate = (text: string) => {
  const clean = redact(text)
  return clean.removed > 0 || hideNumbers(clean.text) !== digitWords(clean.text)
}
/** A label, an option, a name of something: sent as it is unless there is something private in it. */
const label = (v: unknown, max: number) => {
  const text = str(v, max)
  return hasPrivate(text) ? said(text) : text
}
/** A day as the form keeps it (2026-11-20), or an amount: digits, but nobody's private number. */
const ORDINARY = /^(?:\d{4}-\d{2}-\d{2}(?:T[\d:.]+Z?)?|\d{1,9}(?:\.\d{1,2})?)$/

export type ModelField = { key: string; label: string; kind: string; options?: string[]; required?: boolean }
export type ModelContext = {
  phase: string
  asking: { key: string; mode: string } | null
  assistant: string[]
  known: Record<string, string>
  story: string
  fields: ModelField[]
  form?: string
  language?: string
}

/** The conversation and the message as the model may see them, from whatever the browser sent.
 *  Undefined when there is nothing to understand. */
export function forModel(body: unknown): { context: ModelContext; text: string } | undefined {
  if (!plain(body) || !plain(body.context)) return undefined
  const from = body.context
  const text = said(str(body.text, 1500)).trim()
  const fields: ModelField[] = (Array.isArray(from.fields) ? from.fields : []).filter(plain).map((f) => ({
    key: label(f.key, 60),
    label: label(f.label, 200),
    kind: label(f.kind, 40),
    ...(Array.isArray(f.options) ? { options: f.options.map((o) => label(o, 200)) } : {}),
    ...(typeof f.required === 'boolean' ? { required: f.required } : {}),
  }))
  if (!text || !fields.length) return undefined
  const kindOf = new Map(fields.map((f) => [f.key, f.kind]))
  const known: Record<string, string> = {}
  for (const [key, value] of Object.entries(plain(from.known) ? from.known : {})) {
    if (typeof value !== 'string' || !value) continue
    const name = label(key, 60)
    if (value === NOT_PROVIDED || value === GIVEN) known[name] = value
    else if (PRIVATE_KEYS.has(key) || PRIVATE_KINDS.has(kindOf.get(key) ?? '')) known[name] = GIVEN
    else known[name] = ORDINARY.test(value) ? value : hasPrivate(value) ? GIVEN : value.slice(0, 400)
  }
  const asking = plain(from.asking) ? { key: label(from.asking.key, 60), mode: label(from.asking.mode, 20) } : null
  const context: ModelContext = {
    phase: label(from.phase, 40),
    asking,
    // Assisa's last few lines: her own words, but a line can repeat a number back.
    assistant: (Array.isArray(from.assistant) ? from.assistant : []).filter((m): m is string => typeof m === 'string').slice(-3).map((m) => said(m.slice(0, 4000))),
    known,
    // The customer's own account, kept whole so the model can add to it: secrets and identity
    // numbers out (as the browser stored it), nothing else changed.
    story: redact(str(from.story, 20000)).text,
    fields,
    ...(typeof from.form === 'string' && from.form ? { form: label(from.form, 80) } : {}),
    ...(from.language === 'pcm' ? { language: 'pcm' } : {}),
  }
  return { context, text }
}
