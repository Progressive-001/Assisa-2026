// The contact forms reach the team by email. Resend is never called here: the server runs with a
// stand-in for fetch that records what would have been sent.
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { contactEmail, readContact } from '../../server/contact.ts'

const realFetch = globalThis.fetch
let emails: { body: Record<string, unknown>; auth: string }[] = []
let resendStatus = 200

/** One API server with the given settings, called with the real fetch; Resend calls are recorded. */
async function serve(env: Record<string, string>) {
  const handle = apiHandler(keysFromEnv(env))
  const server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise<void>((done) => server.listen(0, done))
  const address = server.address()
  return { server, base: `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}` }
}

let live: { server: Server; base: string }
let unset: { server: Server; base: string }
beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
    if (String(url).startsWith('https://api.resend.com/')) {
      emails.push({ body: JSON.parse(String(init!.body)), auth: String((init!.headers as Record<string, string>).Authorization) })
      return new Response('{"id":"x"}', { status: resendStatus })
    }
    return realFetch(url, init)
  })
  vi.spyOn(console, 'info').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  live = await serve({ RESEND_API_KEY: 're_test', CONTACT_TO: 'team@example.com' })
  unset = await serve({})
})
afterAll(() => {
  live.server.close()
  unset.server.close()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
beforeEach(() => {
  emails = []
  resendStatus = 200
})

let ip = 1
const send = (base: string, body: unknown, headers: Record<string, string> = {}) =>
  realFetch(`${base}/api/contact`, {
    method: 'POST',
    // A new visitor each time, so the hourly limit doesn't get in the way (except where tested).
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `10.0.0.${ip++}`, ...headers },
    body: JSON.stringify(body),
  })
const pilot = { kind: 'pilot', institution: 'Example Bank Plc', name: 'Adaeze Okafor, Head of CX', email: 'adaeze@example.com', took: 20_000 }

describe('the contact forms', () => {
  it('a pilot request is emailed to the team, with the visitor as the reply-to', async () => {
    const r = await send(live.base, pilot)
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ sent: true })
    expect(emails).toHaveLength(1)
    expect(emails[0].auth).toBe('Bearer re_test')
    expect(emails[0].body).toMatchObject({ from: 'Assisa website <onboarding@resend.dev>', to: ['team@example.com'], reply_to: 'adaeze@example.com', subject: 'Pilot discussion: Example Bank Plc' })
    expect(emails[0].body.text).toMatch(/Institution: Example Bank Plc\nName: Adaeze Okafor, Head of CX\nEmail: adaeze@example.com/)
  })

  it('"Get started" from the demo carries what they would start with', async () => {
    await send(live.base, { kind: 'get-started', institution: 'City Hospital', name: 'Musa', email: 'm@example.com', role: 'Admin', startWith: 'Patient registration', locations: '2–3', took: 60_000 })
    expect(emails[0].body.subject).toBe('Get started: City Hospital')
    expect(emails[0].body.text).toMatch(/Start with: Patient registration\nLocations to start: 2–3/)
  })

  it('a missing name or a bad email is refused, and nothing is sent', async () => {
    expect((await send(live.base, { ...pilot, name: ' ' })).status).toBe(400)
    expect((await send(live.base, { ...pilot, email: 'not-an-email' })).status).toBe(400)
    expect(emails).toHaveLength(0)
  })

  it('a spam bot (sent at once, or without the form) is told it worked, and nothing is sent', async () => {
    const tooFast = await send(live.base, { ...pilot, took: 300 })
    expect(tooFast.status).toBe(200)
    const { took: _, ...noForm } = pilot
    expect((await send(live.base, noForm)).status).toBe(200)
    expect(emails).toHaveLength(0)
  })

  it('a field the browser filled in by itself no longer stops a real message (5 Nov live test)', async () => {
    await send(live.base, { ...pilot, website: 'https://example.com', leave_this_empty: 'Emmanuel' })
    expect(emails).toHaveLength(1)
  })

  it('a full form in a script that takes 3 bytes a character is accepted, not cut off by the size limit', async () => {
    const c = 'あ'
    const full = {
      kind: 'pilot',
      institution: c.repeat(150),
      name: c.repeat(100),
      role: c.repeat(100),
      email: `${'a'.repeat(240)}@example.com`,
      message: c.repeat(1000),
      page: `https://www.example.com/${'p'.repeat(175)}`,
      took: 20_000,
    }
    expect(Buffer.byteLength(JSON.stringify(full))).toBeGreaterThan(4096)
    const r = await send(live.base, full)
    expect(r.status).toBe(200)
    expect(emails).toHaveLength(1)
    expect(String(emails[0].body.text)).toContain(`Message: ${c.repeat(1000)}`)
  })

  it('at most 5 messages per visitor an hour', async () => {
    const same = { 'X-Forwarded-For': '192.0.2.50' }
    for (let i = 0; i < 5; i++) expect((await send(live.base, pilot, same)).status).toBe(200)
    expect((await send(live.base, pilot, same)).status).toBe(429)
    expect(emails).toHaveLength(5)
  })

  it('says so honestly when it isn’t set up, or the email service fails', async () => {
    expect((await send(unset.base, pilot)).status).toBe(503)
    resendStatus = 403
    expect((await send(live.base, pilot)).status).toBe(502)
  })

  it('the website (another address) may send it; other sites may not', async () => {
    const pre = await realFetch(`${live.base}/api/contact`, { method: 'OPTIONS', headers: { Origin: 'https://assisa-site.vercel.app' } })
    expect(pre.status).toBe(204)
    expect(pre.headers.get('Access-Control-Allow-Origin')).toBe('https://assisa-site.vercel.app')
    const ok = await send(live.base, pilot, { Origin: 'https://assisa-site.vercel.app' })
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe('https://assisa-site.vercel.app')
    expect((await send(live.base, pilot, { Origin: 'https://evil.example' })).status).toBe(403)
  })
})

describe('the email', () => {
  it('keeps every field on one line, so nothing can be slipped into the subject', () => {
    const form = readContact({ ...pilot, institution: 'Bank\r\nBcc: x@example.com' })
    expect('problem' in form).toBe(false)
    if ('problem' in form) return
    expect(contactEmail(form).subject).toBe('Pilot discussion: Bank Bcc: x@example.com')
  })

  it('carries the visitor’s whole message, on one line and within its limit', () => {
    const long = 'We run 40 branches.\nComplaints take too long. '.repeat(60)
    const form = readContact({ ...pilot, message: long })
    if ('problem' in form) throw new Error(form.problem)
    expect(form.message.length).toBe(1000)
    expect(form.message).not.toMatch(/\n/)
    expect(contactEmail(form).text).toContain('Message: We run 40 branches. Complaints take too long.')
    const none = readContact({ ...pilot })
    if ('problem' in none) throw new Error(none.problem)
    expect(contactEmail(none).text).not.toContain('Message:')
  })
})
