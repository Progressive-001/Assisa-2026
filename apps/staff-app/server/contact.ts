// The contact forms: the website's "Request a pilot discussion" and the demo's "Get started".
// Each one is emailed to the team through Resend (https://resend.com), with the visitor's email as
// the reply-to address, so answering is just "Reply".
//
//   POST /api/contact  { kind, institution, name, email, role?, startWith?, locations?, page? } → { sent }
//
// Settings (Vercel's environment variables, never in the code):
//   RESEND_API_KEY  the Resend key
//   CONTACT_TO      where the emails go (until a domain is verified in Resend, this must be the
//                   email address the Resend account was created with)
//   CONTACT_FROM    optional sender, e.g. "Assisa <hello@assisa.ng>" once a domain is verified;
//                   default "Assisa website <onboarding@resend.dev>"
//   SITE_ORIGINS    optional, extra website addresses allowed to send the form (comma-separated);
//                   https://assisa-site.vercel.app and localhost are always allowed
//
// Spam: a hidden field people never fill in ("website"), and at most 5 messages per visitor an hour.
// Nothing is stored: the details go into the email only, and the logs say only whether it was sent.

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Counters } from './counters.ts'
import { visitorKey } from './guestLimits.ts'
import { json, readBody, visitorOf } from './http.ts'

export type ContactSettings = { resendKey?: string; to?: string; from: string; origins: string[] }

const RESEND = 'https://api.resend.com/emails'
const SITE = 'https://assisa-site.vercel.app'
const PER_HOUR = 5

export function contactFromEnv(env: Record<string, string | undefined>): ContactSettings {
  return {
    resendKey: env.RESEND_API_KEY || undefined,
    to: env.CONTACT_TO || undefined,
    from: env.CONTACT_FROM || 'Assisa website <onboarding@resend.dev>',
    origins: [SITE, ...(env.SITE_ORIGINS ?? '').split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean)],
  }
}

const KINDS = { pilot: 'Pilot discussion', 'get-started': 'Get started' } as const
type Kind = keyof typeof KINDS

/** The form's fields, tidied: one line each, a sensible length. */
export type ContactForm = { kind: Kind; institution: string; name: string; email: string; role: string; startWith: string; locations: string; page: string }

const line = (v: unknown, max = 200) => (typeof v === 'string' ? v.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '')
const EMAIL = /^[^\s@<>()",;]+@[^\s@<>()",;]+\.[^\s@<>()",;]+$/

/** The form, or the reason it can't be sent. */
export function readContact(data: Record<string, unknown>): ContactForm | { problem: string } {
  const kind: Kind = data.kind === 'get-started' ? 'get-started' : 'pilot'
  const form: ContactForm = {
    kind,
    institution: line(data.institution),
    name: line(data.name),
    email: line(data.email, 254),
    role: line(data.role),
    startWith: line(data.startWith, 80),
    locations: line(data.locations, 40),
    page: line(data.page, 200),
  }
  if (!form.institution) return { problem: 'Please add your institution.' }
  if (!form.name) return { problem: 'Please add your name.' }
  if (!EMAIL.test(form.email)) return { problem: 'Please add a work email we can reply to.' }
  return form
}

/** The email the team receives. Plain text: nothing from the form is read as markup. */
export function contactEmail(form: ContactForm) {
  const rows: [string, string][] = [
    ['Institution', form.institution],
    ['Name', form.name],
    ['Role', form.role],
    ['Email', form.email],
    ['Start with', form.startWith],
    ['Locations to start', form.locations],
    ['Sent from', form.page],
  ]
  return {
    subject: `${KINDS[form.kind]}: ${form.institution}`,
    text: [
      `New "${KINDS[form.kind]}" request from the Assisa ${form.kind === 'get-started' ? 'demo' : 'website'}.`,
      '',
      ...rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
      '',
      'Reply to this email to answer them directly.',
    ].join('\n'),
  }
}

/** Whether the website at `origin` may send the form from the browser. */
function allowedOrigin(settings: ContactSettings | undefined, origin: string) {
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) || !!settings?.origins.includes(origin)
}

export async function handleContact(settings: ContactSettings | undefined, counters: Counters, mock: boolean, req: IncomingMessage, res: ServerResponse) {
  // The website is on another address than this API: allow it to send the form.
  const origin = String(req.headers.origin ?? '')
  if (origin && allowedOrigin(settings, origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
  }
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'POST')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Access-Control-Max-Age', '86400')
    res.statusCode = 204
    return void res.end()
  }
  if (req.method !== 'POST') return json(res, 405, { error: 'POST only' })
  if (origin && !allowedOrigin(settings, origin)) return json(res, 403, { error: 'Not allowed from this site' })

  let data: Record<string, unknown>
  try {
    data = JSON.parse((await readBody(req, 4096)).toString('utf8') || '{}') as Record<string, unknown>
  } catch {
    return json(res, 400, { error: 'Bad request' })
  }
  // The hidden field: only a bot fills it in. Answer as if sent, and send nothing.
  if (line(data.website)) {
    console.warn('[contact] hidden field filled in: not emailed (a spam bot, or the browser filled it in)')
    return json(res, 200, { sent: true })
  }

  const form = readContact(data)
  if ('problem' in form) return json(res, 400, { error: form.problem })

  const hour = Math.floor(Date.now() / 3_600_000)
  if ((await counters.add(`assisa:contact:${visitorKey(visitorOf(req))}:${hour}`, 60 * 60)) > PER_HOUR) {
    return json(res, 429, { error: 'Too many messages. Please try again later.' })
  }
  if (mock) {
    console.info(`[contact] practice mode: "${form.kind}" not emailed`)
    return json(res, 200, { sent: true, practice: true })
  }
  if (!settings?.resendKey || !settings.to) {
    console.warn('[contact] not set up: RESEND_API_KEY and CONTACT_TO are needed')
    return json(res, 503, { error: 'The contact form is not set up yet' })
  }

  const email = contactEmail(form)
  const sent = await fetch(RESEND, {
    method: 'POST',
    headers: { Authorization: `Bearer ${settings.resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: settings.from, to: [settings.to], reply_to: form.email, subject: email.subject, text: email.text }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null)
  if (!sent?.ok) {
    // Resend's own message says what is wrong with the setup (never the visitor's details).
    const detail = sent ? (await sent.text().catch(() => '')).slice(0, 300) : 'network error'
    console.error(`[contact] email not sent: ${sent?.status ?? 0} ${detail}`)
    return json(res, 502, { error: 'The message could not be sent' })
  }
  console.info(`[contact] "${form.kind}" emailed`)
  return json(res, 200, { sent: true })
}
