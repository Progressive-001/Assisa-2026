// Feedback from "Try the demo" reaches the team by email. Resend is never called here: the server
// runs with a stand-in for fetch that records what would have been sent.
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { feedbackEmail, readFeedback } from '../../server/feedback.ts'
import { checkFeedback } from '../../src/features/guest/feedback.ts'

const realFetch = globalThis.fetch
let emails: Record<string, unknown>[] = []

async function serve(env: Record<string, string>) {
  const handle = apiHandler(keysFromEnv(env))
  const server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise<void>((done) => server.listen(0, done))
  const address = server.address()
  return { server, base: `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}` }
}

let live: { server: Server; base: string }
let practice: { server: Server; base: string }
beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
    if (String(url).startsWith('https://api.resend.com/')) {
      emails.push(JSON.parse(String(init!.body)))
      return new Response('{"id":"x"}', { status: 200 })
    }
    return realFetch(url, init)
  })
  vi.spyOn(console, 'info').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  live = await serve({ RESEND_API_KEY: 're_test', CONTACT_TO: 'team@example.com' })
  practice = await serve({ VOICE_MOCK: '1', RESEND_API_KEY: 're_test', CONTACT_TO: 'team@example.com' })
})
afterAll(() => {
  live.server.close()
  practice.server.close()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
beforeEach(() => {
  emails = []
})

let ip = 1
const send = (base: string, body: unknown, headers: Record<string, string> = {}) =>
  realFetch(`${base}/api/feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `10.1.0.${ip++}`, ...headers },
    body: JSON.stringify(body),
  })
const demo = { ended: 'finished', details: 7, messages: 9, seconds: 192, situation: 'My transfer didn’t arrive', device: 'phone' }
const full = { worked: 'partly', helps: 'yes', who: 'bank-staff', note: 'It asked my name twice.\nOtherwise great.', email: 'ada@example.com', demo, took: 25_000 }

describe('demo feedback', () => {
  it('is emailed to the team: their answers, their words and how the demo went', async () => {
    const r = await send(live.base, full)
    expect(r.status).toBe(200)
    expect(emails).toHaveLength(1)
    expect(emails[0]).toMatchObject({ to: ['team@example.com'], reply_to: 'ada@example.com', subject: 'Demo feedback: worked partly, would help yes' })
    const text = String(emails[0].text)
    expect(text).toMatch(/Did Assisa understand them and fill the form\? Partly/)
    expect(text).toMatch(/Would it help customers at a bank\? Yes/)
    expect(text).toMatch(/Who they are: Works at a bank/)
    expect(text).toMatch(/It asked my name twice.\nOtherwise great./)
    expect(text).toMatch(/Finished the form · 7 details filled · 9 messages · 3:12 · on a phone · played “My transfer didn’t arrive”/)
  })

  it('only the first answer is needed; no email means no reply-to', async () => {
    await send(live.base, { worked: 'no', demo: { ...demo, ended: 'time' }, took: 5_000 })
    expect(emails[0].reply_to).toBeUndefined()
    expect(emails[0].subject).toBe('Demo feedback: worked no')
    expect(String(emails[0].text)).toMatch(/\(nothing written\)[\s\S]*Ran out of time[\s\S]*They left no email\./)
  })

  it('without the first answer, or with a bad email, it is refused and nothing is sent', async () => {
    expect((await send(live.base, { ...full, worked: undefined })).status).toBe(400)
    expect((await send(live.base, { ...full, worked: 'great' })).status).toBe(400)
    const bad = await send(live.base, { ...full, email: 'not-an-email' })
    expect(bad.status).toBe(400)
    expect(((await bad.json()) as { error: string }).error).toMatch(/email/)
    expect(emails).toHaveLength(0)
  })

  it('a spam bot (sent at once, or without the questions) is told it worked, and nothing is sent', async () => {
    expect((await send(live.base, { ...full, took: 200 })).status).toBe(200)
    const { took: _, ...noForm } = full
    expect((await send(live.base, noForm)).status).toBe(200)
    expect(emails).toHaveLength(0)
  })

  it('at most 5 per visitor an hour', async () => {
    const same = { 'X-Forwarded-For': '192.0.2.77' }
    for (let i = 0; i < 5; i++) expect((await send(live.base, full, same)).status).toBe(200)
    expect((await send(live.base, full, same)).status).toBe(429)
    expect(emails).toHaveLength(5)
  })

  it('practice mode sends nothing, and doesn’t use up the hourly limit', async () => {
    const same = { 'X-Forwarded-For': '192.0.2.78' }
    for (let i = 0; i < 8; i++) expect(await (await send(practice.base, full, same)).json()).toEqual({ sent: true, practice: true })
    expect(emails).toHaveLength(0)
  })

  it('over the limit, it says why (5 Nov: a tester saw only “didn’t reach us”)', async () => {
    const same = { 'X-Forwarded-For': '192.0.2.79' }
    for (let i = 0; i < 5; i++) await send(live.base, full, same)
    const over = await send(live.base, full, same)
    expect(over.status).toBe(429)
    expect(((await over.json()) as { error: string }).error).toMatch(/several times this hour/)
  })
})

describe('reading the feedback', () => {
  it('unknown answers and counts are tidied, never passed through', () => {
    const f = readFeedback({ worked: 'yes', helps: 'definitely', who: '<b>me</b>', demo: { ended: 'hacked', details: -4, messages: 1e9, seconds: 'x', device: 'tv' } })
    expect('problem' in f).toBe(false)
    if ('problem' in f) return
    expect(f).toMatchObject({ helps: undefined, who: undefined, demo: { ended: 'early', details: 0, messages: 999, seconds: 0, device: 'computer' } })
  })

  it('keeps the subject on one line whatever they write', () => {
    const f = readFeedback({ worked: 'yes', note: 'line one\r\nBcc: x@example.com' })
    if ('problem' in f) throw new Error(f.problem)
    expect(feedbackEmail(f).subject).not.toMatch(/\n/)
    expect(feedbackEmail(f).text).toMatch(/line one\nBcc: x@example.com/)
  })

  it('in the browser, the first answer is needed and a written email must look like one', () => {
    expect(checkFeedback({ note: '', email: '' })).toMatch(/Yes, Partly or No/)
    expect(checkFeedback({ worked: 'yes', note: '', email: 'nope' })).toMatch(/email/)
    expect(checkFeedback({ worked: 'yes', note: '', email: '' })).toBeUndefined()
  })
})
