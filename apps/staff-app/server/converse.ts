import { createHmac, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { practiceUnderstanding, usageFromResponses, type Usage } from './costs.ts'
import { OPENAI_RESPONSES, outputText } from './understand.ts'
import { checkReply, deidentify } from '../src/features/privacy/deidentify.ts'
import { isApprovedLine, type FormWords } from '../src/features/privacy/approvedLines.ts'
import { speakable } from '../src/features/voice/speakable.ts'

// Bank Privacy Mode's conversation path: a reply in her words when her fixed lines don't cover what
// the customer said (an off-topic question, a worry, "what happens next?", a box on an uploaded form
// they don't understand). Her own rules still decide everything else.
//
//   POST /api/converse  { sentence, form: { name, fields: [{ label, question, state }] }, asking, language }
//                       → { reply: string | null, token?: string }
//
// What is sent to the model, rebuilt here from whatever the browser sent (never passed on as it came):
//   · the customer's sentence, DE-IDENTIFIED again here (privacy/deidentify.ts): every name, phone,
//     email, address, account number, reference, amount, date and long number is a placeholder;
//   · the form's field labels and questions with each one's STATE (captured, missing, needs
//     confirmation): never a value. Any form, the bank's or one the customer uploaded;
//   · the question she is asking now, and the language.
// The model only phrases a reply. It can't set or change any detail: the reply is plain text, the
// browser's workflow is the only source of truth, and a reply is used only as words to say.
// Every reply is checked here before it goes back (checkReply: no personal value, no placeholder,
// no number but a small one, no link, no promise); one that fails comes back as null and she says
// her fixed line instead. A reply that passes is signed, so /api/tts will voice exactly it in Bank
// Privacy Mode, and nothing else that wasn't approved. Replies are never cached or stored, requests
// go with store: false, and only timings are logged.
//
// One setting: PRIVATE_REPLIES=off turns this path off (default on in Bank Privacy Mode).

export const DEFAULT_CONVERSE_MODEL = 'gpt-5.4-mini'
const MAX_BODY = 12 * 1024
const TIMEOUT_MS = 8000
const STATES = new Set(['captured', 'missing', 'needs confirmation', 'confirmed', 'corrected'])

export const INSTRUCTIONS = `You write what Assisa says next. Assisa is a warm, calm digital assistant who helps a person fill in a form by talking, at a kiosk or a counter. The form may be anything: a bank complaint, a hospital, school, visa or utility form. Never assume it is a bank form unless the form's name or fields say so.

You receive the person's latest sentence with every personal detail replaced by a placeholder ([NAME], [PHONE], [EMAIL], [ADDRESS], [ACCOUNT], [REFERENCE], [AMOUNT], [DATE], [NUMBER]), the form's fields with their state only (captured, missing, needs confirmation), and the question Assisa is asking now. Her own rules have already tried to read the sentence; you are asked only because it was not a plain answer: a question, a worry, small talk, something unexpected.

Write one or two short sentences, the way a kind, experienced person at a counter would say them aloud:
- Respond to what they actually said, then lead back gently to the current question (end with it, in simple words), or to the next missing field if there is no current question.
- If they ask what a field means, explain it in plain everyday words, from its label and question only.
- If they ask what happens next: once the form is complete, they check it on the screen and confirm, and a member of staff takes it from there. Nothing more.
- Warm, relaxed, brief. An occasional "Hmm," or "I see." is fine; never more than one such word, and not every time. No exaggerated emotion, no repeated apologies.
- Never include any personal detail, number or placeholder; if the reply would need one, say "that's on the screen" instead. Never ask for or mention a PIN, password, OTP, BVN, NIN or card number. No links, no email addresses.
- Never say a detail was noted, saved, changed or filled in: only the workflow does that.
- Never promise or predict an outcome (a refund, money returned, "it will be solved", a time it will take). Never invent rules, fees or timelines.
- Stay professional: never flirt or comment on anything personal; politely bring it back to the form.
- Never use dashes. Never use the word "AI".`

const PIDGIN = ` Write in simple, respectful Nigerian Pidgin, the way a respectful officer speaks it ("dey", "wetin", "make we", "e go reach"), never slang like "oya" or "omo".`

const plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
/** A label or question of the form: its own wording, with anything personal taken out all the same. */
const words = (v: unknown, max: number) => deidentify(str(v, max)).replace(/[\r\n]+/g, ' ').trim()

export type ConverseInput = {
  sentence: string
  form: { name?: string; fields: { label: string; question?: string; state: string }[] }
  asking: { label: string; question: string } | null
  language: 'en' | 'pcm'
}

/** What the model may see, rebuilt from whatever the browser sent. Undefined: nothing to answer. */
export function converseInput(body: unknown): ConverseInput | undefined {
  if (!plain(body)) return undefined
  const sentence = deidentify(str(body.sentence, 600))
  if (!sentence || !/\p{L}/u.test(sentence)) return undefined
  const form = plain(body.form) ? body.form : {}
  const fields = (Array.isArray(form.fields) ? form.fields : [])
    .filter(plain)
    .slice(0, 60)
    .map((f) => ({ label: words(f.label, 80), ...(f.question ? { question: words(f.question, 200) } : {}), state: STATES.has(String(f.state)) ? String(f.state) : 'missing' }))
    .filter((f) => f.label)
  const asking = plain(body.asking) && str(body.asking.label, 80) ? { label: words(body.asking.label, 80), question: words(body.asking.question, 200) } : null
  const name = words(form.name, 80)
  return { sentence, form: { ...(name ? { name } : {}), fields }, asking, language: body.language === 'pcm' ? 'pcm' : 'en' }
}

/** The key replies are signed with: derived from a server secret, the same on every instance. */
export const replyKey = (secret: string | undefined) => createHmac('sha256', secret || 'assisa-practice').update('assisa-generated-reply-v1').digest()
export const signReply = (key: Buffer, reply: string) => createHmac('sha256', key).update(reply).digest('base64url')
export function verifyReply(key: Buffer, reply: string, token: unknown): boolean {
  if (typeof token !== 'string' || checkReply(reply) !== reply) return false
  const want = Buffer.from(signReply(key, reply))
  const got = Buffer.from(token)
  return want.length === got.length && timingSafeEqual(want, got)
}

/** A line for the outside voice in Bank Privacy Mode: approved fixed lines, with signed generated
 *  replies in among them. Each generated part must be signed here and pass the checks again. */
export function approvedWithGenerated(text: string, generated: unknown, key: Buffer, forms: readonly FormWords[]): boolean {
  const parts = (Array.isArray(generated) ? generated : []).filter(plain).slice(0, 4)
  let rest = text
  for (const p of parts) {
    const reply = str(p.text, 400)
    if (!reply || !verifyReply(key, reply, p.token)) return false
    // As written, or as it is said aloud (speakable.ts: "POS" as "P O S").
    const said = [reply, speakable(reply)].find((r) => rest.includes(r))
    if (!said) return false
    const at = rest.indexOf(said)
    rest = `${rest.slice(0, at)} ${rest.slice(at + said.length)}`
  }
  if (!parts.length) return false
  rest = rest.replace(/\s+/g, ' ').trim()
  return !rest || isApprovedLine(rest, forms)
}

const log = (status: number | string, started: number, extra = '') => console.info(`[converse] ${status} in ${Date.now() - started} ms${extra ? ` (${extra})` : ''}`)

function reply(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(data))
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const c of req as AsyncIterable<Buffer>) {
    size += c.length
    if (size > MAX_BODY) throw new Error('too large')
    chunks.push(c)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export type ConverseDeps = { key?: string; model: string; mock: boolean; signKey: Buffer; send?: typeof fetch; onUsage?: (usage: Usage | undefined) => void }

export async function converseMessage(deps: ConverseDeps, req: IncomingMessage, res: ServerResponse) {
  const started = Date.now()
  let body: unknown
  try {
    body = await readJson(req)
  } catch {
    return reply(res, 400, { error: 'Bad request' })
  }
  const input = converseInput(body)
  if (!input) return reply(res, 400, { error: 'Nothing to answer' })
  const instructions = INSTRUCTIONS + (input.language === 'pcm' ? PIDGIN : '')
  const message = JSON.stringify(input)
  // Practice mode: spend nothing; she says her fixed line.
  if (deps.mock) {
    deps.onUsage?.(practiceUnderstanding(deps.model, instructions.length + message.length))
    return reply(res, 200, { reply: null, mock: true })
  }
  if (!deps.key) return reply(res, 503, { error: 'OPENAI_API_KEY is not set in apps/staff-app/.env.local' })
  const send = deps.send ?? fetch
  const upstream = await send(OPENAI_RESPONSES, {
    method: 'POST',
    headers: { Authorization: `Bearer ${deps.key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: deps.model,
      instructions,
      input: message,
      store: false,
      max_output_tokens: 300,
      reasoning: { effort: 'none' },
      text: { format: { type: 'json_schema', name: 'reply', strict: true, schema: { type: 'object', additionalProperties: false, required: ['reply'], properties: { reply: { type: ['string', 'null'] } } } } },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null)
  if (!upstream?.ok) {
    log(upstream?.status ?? 0, started, 'no reply')
    return reply(res, 200, { reply: null })
  }
  const data = (await upstream.json().catch(() => ({}))) as { usage?: unknown }
  deps.onUsage?.(usageFromResponses(deps.model, data.usage))
  let said: unknown = null
  try {
    said = (JSON.parse(outputText(data) ?? 'null') as { reply?: unknown } | null)?.reply ?? null
  } catch {
    said = null
  }
  const checked = checkReply(said)
  log(200, started, checked ? 'reply' : said ? 'reply refused by the checks' : 'no reply')
  if (!checked) return reply(res, 200, { reply: null })
  return reply(res, 200, { reply: checked, token: signReply(deps.signKey, checked) })
}
