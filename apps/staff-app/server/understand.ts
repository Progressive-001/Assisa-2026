import type { IncomingMessage, ServerResponse } from 'node:http'
import { practiceUnderstanding, usageFromResponses, type Usage } from './costs.ts'

// Understanding: an OpenAI text model reads the customer's message, in the context of the
// conversation, and says what it means: an answer, a correction, their story, something else.
//
//   POST /api/understand  { context, text } → { ai: Interpretation | null }
//
// It only interprets. It copies values as the customer said them and never writes Assisa's replies:
// the on-device engine checks every value it returns and decides what to say. If this endpoint fails
// (no key, offline, no credit, a slow answer), the engine works on its own rules, as before.
// The text has already been redacted in the browser (no BVN, NIN, card numbers, PINs or OTPs).
// Requests are sent with store: false, and only timings are logged, never what was said.

export const OPENAI_RESPONSES = 'https://api.openai.com/v1/responses'
/** Small and fast; one message costs a fraction of a US cent. Override with OPENAI_UNDERSTAND_MODEL. */
export const DEFAULT_UNDERSTAND_MODEL = 'gpt-5.4-mini'
const MAX_BODY = 32 * 1024
// The first request with this answer format can take a few seconds longer while OpenAI prepares it.
const TIMEOUT_MS = 10000

type FieldInfo = { key: string; label: string; kind: string; options?: string[]; required?: boolean }
type Context = {
  phase: string
  asking?: { key: string; mode: string } | null
  /** Assisa's last few messages, oldest first. */
  assistant: string[]
  /** What Assisa has so far: key → value ("(not provided)" for skipped details). */
  known: Record<string, string>
  story: string
  fields: FieldInfo[]
  /** The form's name, for any form other than the transaction complaint. */
  form?: string
  language?: string
}

const INSTRUCTIONS = `You help Assisa, a digital assistant in a Nigerian bank branch, understand a customer who is filling in a transaction complaint form by talking or typing. Customers speak Nigerian English or Nigerian Pidgin, and speech-to-text can garble words, so read for meaning.

You receive the conversation context (the phase, the question Assisa is asking, her last messages, the details she already has, the story so far, the form's fields) and the customer's latest message. Say what the message means. You do not reply to the customer.

intent:
- "answer": answers the question being asked.
- "correction": says an earlier detail is wrong, or gives a different value for a detail Assisa already has.
- "add_detail": gives a detail that wasn't asked, or one they skipped before ("I have an email after all").
- "story": explains what happened (only when the phase is "story", or when they add to their explanation).
- "decline": doesn't have an optional detail ("I don't have one", "no email").
- "yes" / "no": a plain yes or no to a check or to the read-back.
- "other_service": wants something that isn't a transaction complaint (card renewal, account opening, statement, PIN reset, loan...).
- "question": asks Assisa something.
- "smalltalk": a greeting, thanks, or filler with nothing to act on.
- "off_topic": anything personal, romantic, flirty, sexual, rude or abusive, or unrelated to the form and the bank ("I love you", "will you marry me", "you are stupid", jokes, asking about Assisa's private life). Never engage with it: reply must be null.
- "unclear": you can't tell.

details: every field value the message contains, for any field, including the one being asked.
- Copy values exactly as the customer gave them; never guess, complete or invent. Leave a field out if unsure.
- customerName: the name as spelt. If they fix a spelling ("it's R, not Y"), give the whole corrected name based on the one Assisa has.
- amount: as said, with digits where possible ("200,000", "50k", "two hundred thousand naira").
- txnDate: the customer's own words for the day ("yesterday", "last Monday", "3 October"); never convert to a date.
- choice fields: exactly one of the listed options, only if the message clearly means it.
- phone, accountNumber, txnRef: the digits and letters as said; email: written as an email address.
- is_correction: true when the customer is changing a detail Assisa already has (in "known"), or says it was wrong.
- For privacy, long numbers in the message appear as "[number]" and private details in "known" as "(given)". Never return "[number]" or "(given)" as a value: leave such a field out (Assisa reads numbers herself), but still give the right intent.

ask_for: fields Assisa should ask for because the customer says one is wrong without giving the right value ("my name is wrong"), or wants to give one but hasn't said it yet ("I have an email address", "I'd like to add my email").
declined: optional fields the customer says they don't have.
story: only if this message tells Assisa something about what happened. Then give the customer's full account so far: the existing story plus what they add now, in their own words, in the first person, tidied into clear sentences, with no facts they didn't say. Otherwise null. A name, a greeting or a detail like a phone number is not a story.
other_service: a short label for what they want ("renew a card") when intent is "other_service", otherwise null.

reply: think about what the customer meant, the way a kind, sensible member of staff would. When the message is not simply an answer Assisa can take (they say "yes, I have it" without the value, ask a question, don't understand, are unsure, make small talk, or say something unexpected), write what Assisa should say next: one or two short, warm, plain sentences in Nigerian English that respond to what they said and lead back to the question being asked (end with that question, in simple words). Otherwise null.
- Write it the way a person at the counter would say it aloud, in natural, correct, everyday wording. Use commas and full stops; never a dash ("—" or "–").
- Use only facts in the context. Never invent bank rules, timelines, fees or outcomes, and never promise anything.
- Never ask for or mention a PIN, password, OTP, BVN, NIN, card number or CVV. Never include numbers, links or email addresses.
- Never say you have noted, recorded, saved, added or changed anything: Assisa says that herself, only once a value is accepted.
- If they ask why a detail is needed, say simply that the bank's complaint form asks for it so the bank can follow up with them.
- If they want something Assisa can't do, say the staff member will help.
- Stay on the form, like a professional at a bank counter: never flirt, never return affection or compliments, never comment on anything personal, romantic or sexual. Anything like that is "off_topic", with reply null.`

/** The instructions for the request's form: the complaint form's exactly as written, or the same
 *  with another form's name in place of the complaint. */
export function instructionsFor(form?: string, language?: string) {
  const base = language === 'pcm' ? INSTRUCTIONS.replace('plain sentences in Nigerian English', 'plain sentences in simple, respectful Nigerian Pidgin (the customer chose Pidgin). Write it the way a respectful bank officer speaks it: "dey" before a feeling or state ("I dey happy", "e dey fine"), never English grammar words like "do you", "is" or "will" ("You get the reference?", "I don write am", "e go reach"), name what happened ("How much money dem comot for your account?"), "please" more than "abeg", never "una" for one person, no slang such as "oya", "omo" or "how far", and the usual spellings (dey, wey, wetin, comot, dem, make, say)') : INSTRUCTIONS
  const name = String(form ?? '').replace(/[^\p{L}\p{N} ,'’()/&-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 80)
  if (!name) return base
  return base.replace('filling in a transaction complaint form', `filling in the bank's "${name}" form`)
    .replace("wants something that isn't a transaction complaint (card renewal, account opening, statement, PIN reset, loan...)", 'wants something this form does not cover')
    .replace("the bank's complaint form asks for it", "the bank's form asks for it")
}

function schema(keys: string[], optional: string[]) {
  const field = { type: 'string', enum: keys }
  return {
    type: 'object',
    additionalProperties: false,
    required: ['intent', 'details', 'ask_for', 'declined', 'story', 'other_service', 'reply'],
    properties: {
      intent: { type: 'string', enum: ['answer', 'correction', 'add_detail', 'story', 'decline', 'yes', 'no', 'other_service', 'question', 'smalltalk', 'off_topic', 'unclear'] },
      details: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['field', 'value', 'is_correction'],
          properties: { field, value: { type: 'string' }, is_correction: { type: 'boolean' } },
        },
      },
      ask_for: { type: 'array', items: field },
      declined: { type: 'array', items: optional.length ? { type: 'string', enum: optional } : field },
      story: { type: ['string', 'null'] },
      other_service: { type: ['string', 'null'] },
      reply: { type: ['string', 'null'] },
    },
  }
}

const log = (status: number | string, started: number, extra = '') =>
  console.info(`[understand] ${status} in ${Date.now() - started} ms${extra ? ` (${extra})` : ''}`)

function readJson(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => {
      size += c.length
      if (size > MAX_BODY) {
        reject(new Error('too large'))
        req.destroy()
      } else chunks.push(c)
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch (e) {
        reject(e)
      }
    })
    req.on('error', reject)
  })
}

function reply(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(data))
}

/** The model's JSON answer from a Responses API result. */
export function outputText(data: unknown): string | undefined {
  const d = data as { output_text?: string; output?: { type?: string; content?: { type?: string; text?: string }[] }[] }
  if (typeof d.output_text === 'string') return d.output_text
  for (const item of d.output ?? []) for (const c of item.content ?? []) if (c.type === 'output_text' && c.text) return c.text
  return undefined
}

/** `onUsage` hears what each answered call used (undefined: no usage report), for the cost per
 *  conversation (costs.ts); in practice mode, made-up usage of a plausible size. */
export async function understandMessage(key: string | undefined, model: string, mock: boolean, req: IncomingMessage, res: ServerResponse, onUsage?: (usage: Usage | undefined) => void) {
  const started = Date.now()
  let body: { context?: Context; text?: string }
  try {
    body = (await readJson(req)) as typeof body
  } catch {
    return reply(res, 400, { error: 'Bad request' })
  }
  const text = String(body.text ?? '').slice(0, 1500).trim()
  const context = body.context
  if (!text || !context?.fields?.length) return reply(res, 400, { error: 'Nothing to understand' })
  const input = JSON.stringify({ context, message: text })
  const instructions = instructionsFor(context.form, context.language)
  // Practice mode: spend nothing; the engine uses its own rules.
  if (mock) {
    onUsage?.(practiceUnderstanding(model, instructions.length + input.length))
    return reply(res, 200, { ai: null, mock: true })
  }
  if (!key) return reply(res, 503, { error: 'OPENAI_API_KEY is not set in apps/staff-app/.env.local' })

  const keys = context.fields.map((f) => f.key).filter((k) => /^[a-zA-Z]{2,30}$/.test(k))
  const optional = context.fields.filter((f) => !f.required).map((f) => f.key)
  // Fast first: no reasoning. If this model doesn't take that setting, try the next one (a refused
  // request costs nothing).
  const efforts: (string | null)[] = ['none', 'minimal', null]
  let upstream: Response | null = null
  for (const effort of efforts) {
    upstream = await fetch(OPENAI_RESPONSES, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        instructions,
        input,
        store: false,
        max_output_tokens: 1200,
        ...(effort ? { reasoning: { effort } } : {}),
        text: { format: { type: 'json_schema', name: 'interpretation', strict: true, schema: schema(keys, optional) } },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch(() => null)
    if (upstream?.status !== 400) break
    const detail = await upstream.clone().text().catch(() => '')
    if (!/reasoning|effort/i.test(detail)) break
  }
  if (!upstream?.ok) {
    const status = upstream?.status ?? 0
    const detail = upstream ? (await upstream.text().catch(() => '')).slice(0, 300) : 'network error or timeout'
    // OpenAI's own error message (about the request, never the customer's words), to see what went wrong.
    log(status, started, `${model}: ${detail.replace(/\s+/g, ' ').slice(0, 200)}`)
    return reply(res, status === 429 ? 429 : 502, { error: 'Understanding service unavailable', status, detail })
  }
  const data = (await upstream.json().catch(() => ({}))) as { usage?: { input_tokens?: number; output_tokens?: number } }
  onUsage?.(usageFromResponses(model, data.usage))
  let ai: unknown = null
  try {
    ai = JSON.parse(outputText(data) ?? 'null')
  } catch {
    ai = null
  }
  log(200, started, `${model}, ${data.usage?.input_tokens ?? '?'} in / ${data.usage?.output_tokens ?? '?'} out tokens`)
  return reply(res, 200, { ai })
}
