// Feedback from "Try the demo": did Assisa work for them, would it help, and what we should improve.
// Kept for the owner's page (/api/demo/stats, feedbackStore.ts), and emailed to the team through
// Resend like the contact forms (same settings: RESEND_API_KEY, CONTACT_TO, CONTACT_FROM).
//
//   POST /api/feedback  { worked, helps?, who?, note?, email?, demo, took } → { sent }
//
// Nothing the guest said in the demo is sent: only their answers here, and counts about the demo
// (how it ended, details filled, messages, time, the situation they played, phone or computer).
// Spam: a form sent faster than a person could answer is dropped, and at most 5 per visitor an hour.

import type { IncomingMessage, ServerResponse } from 'node:http'
import { EMAIL, emailTeam, line, MIN_FILL_MS, type ContactSettings } from './contact.ts'
import type { Counters } from './counters.ts'
import { visitorKey } from './guestLimits.ts'
import { json, readBody, visitorOf } from './http.ts'

const PER_HOUR = 5

/** The answers, and how each one reads in the email. */
export const WORKED = { yes: 'Yes', partly: 'Partly', no: 'No' } as const
export const HELPS = { yes: 'Yes', maybe: 'Maybe', no: 'No' } as const
export const WHO = { 'bank-staff': 'Works at a bank', customer: 'A bank customer', other: 'Something else' } as const
export const ENDED = { finished: 'Finished the form', time: 'Ran out of time', messages: 'Ran out of messages', early: 'Left before the end' } as const
export const DEVICE = { phone: 'phone', computer: 'computer' } as const

export type Feedback = {
  worked: keyof typeof WORKED
  helps?: keyof typeof HELPS
  who?: keyof typeof WHO
  note: string
  email: string
  demo: { ended: keyof typeof ENDED; details: number; messages: number; seconds: number; situation: string; device: keyof typeof DEVICE }
}

const oneOf = <T extends Record<string, string>>(options: T, v: unknown): keyof T | undefined =>
  typeof v === 'string' && Object.hasOwn(options, v) ? (v as keyof T) : undefined
const count = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : 0)
/** Their own words: kept as paragraphs, a sensible length. */
const words = (v: unknown, max = 1500) =>
  typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max) : ''

/** The feedback, or the reason it can't be sent. */
export function readFeedback(data: Record<string, unknown>): Feedback | { problem: string } {
  const worked = oneOf(WORKED, data.worked)
  if (!worked) return { problem: 'Please say whether Assisa worked for you.' }
  const email = line(data.email, 254)
  if (email && !EMAIL.test(email)) return { problem: 'That email address doesn’t look right. You can leave it empty.' }
  const demo = (data.demo && typeof data.demo === 'object' ? data.demo : {}) as Record<string, unknown>
  return {
    worked,
    helps: oneOf(HELPS, data.helps),
    who: oneOf(WHO, data.who),
    note: words(data.note),
    email,
    demo: {
      ended: oneOf(ENDED, demo.ended) ?? 'early',
      details: count(demo.details, 99),
      messages: count(demo.messages, 999),
      seconds: count(demo.seconds, 24 * 60 * 60),
      situation: line(demo.situation, 80),
      device: oneOf(DEVICE, demo.device) ?? 'computer',
    },
  }
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** The email the team receives. Plain text: nothing from the form is read as markup. */
export function feedbackEmail(f: Feedback) {
  const d = f.demo
  return {
    subject: `Demo feedback: worked ${WORKED[f.worked].toLowerCase()}${f.helps ? `, would help ${HELPS[f.helps].toLowerCase()}` : ''}`,
    text: [
      'Feedback from someone who tried the Assisa demo.',
      '',
      `Did Assisa understand them and fill the form? ${WORKED[f.worked]}`,
      `Would it help customers at a bank? ${f.helps ? HELPS[f.helps] : '(not answered)'}`,
      `Who they are: ${f.who ? WHO[f.who] : '(not answered)'}`,
      '',
      'What they noticed, or what we should improve:',
      f.note || '(nothing written)',
      '',
      `Their demo: ${ENDED[d.ended]} · ${d.details} details filled · ${d.messages} messages · ${mmss(d.seconds)} · on a ${DEVICE[d.device]}${d.situation ? ` · played “${d.situation}”` : ''}`,
      '',
      f.email ? `They’re happy to hear from us: ${f.email} (reply to this email to answer them).` : 'They left no email.',
    ].join('\n'),
  }
}

/** `keep`: saves it and adds it to the demo's usage counts, once it is accepted. Saved first, so
 *  an email that fails (or isn't set up) loses nothing: the email is only the alert. */
export async function handleFeedback(
  settings: ContactSettings | undefined,
  counters: Counters,
  mock: boolean,
  req: IncomingMessage,
  res: ServerResponse,
  keep: (f: Feedback) => Promise<void> = async () => {},
) {
  if (req.method !== 'POST') return json(res, 405, { error: 'POST only' })
  let data: Record<string, unknown>
  try {
    data = JSON.parse((await readBody(req, 8192)).toString('utf8') || '{}') as Record<string, unknown>
  } catch {
    return json(res, 400, { error: 'Bad request' })
  }
  // As with the contact forms: a person takes a moment to answer; a spam bot doesn't.
  const took = typeof data.took === 'number' && Number.isFinite(data.took) ? data.took : undefined
  if (took === undefined || took < MIN_FILL_MS) {
    console.warn(`[feedback] sent ${took === undefined ? 'without the form' : `${Math.round(took)} ms after the form opened`}: not emailed (likely a spam bot)`)
    return json(res, 200, { sent: true })
  }

  const feedback = readFeedback(data)
  if ('problem' in feedback) return json(res, 400, { error: feedback.problem })

  // Practice mode first: trying it out doesn't use up the hourly limit.
  if (mock) {
    await keep(feedback)
    console.info(`[feedback] practice mode: worked "${feedback.worked}", kept, not emailed`)
    return json(res, 200, { sent: true, practice: true })
  }
  const hour = Math.floor(Date.now() / 3_600_000)
  if ((await counters.add(`assisa:feedback:${visitorKey(visitorOf(req))}:${hour}`, 60 * 60)) > PER_HOUR) {
    console.warn('[feedback] over the hourly limit for this visitor: not emailed')
    return json(res, 429, { error: 'You’ve sent feedback several times this hour, so we’ve paused it. Please try again in an hour.' })
  }
  await keep(feedback)
  if (!settings?.resendKey || !settings.to) {
    console.warn('[feedback] kept, not emailed: RESEND_API_KEY and CONTACT_TO are needed for the email')
    return json(res, 200, { sent: true })
  }
  const emailed = await emailTeam(settings, { ...feedbackEmail(feedback), replyTo: feedback.email || undefined }, 'feedback')
  console.info(`[feedback] kept${emailed ? ' and emailed' : ' (the email failed)'} (worked: ${feedback.worked}, helps: ${feedback.helps ?? '-'})`)
  return json(res, 200, { sent: true })
}
