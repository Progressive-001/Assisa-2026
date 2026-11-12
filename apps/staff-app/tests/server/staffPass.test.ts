// On a public deployment the staff console needs the staff passcode before it can use the paid
// services; demo guests don't (they have their own caps). Practice mode: no provider is called.
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'

let server: Server
let base = ''
beforeAll(async () => {
  const handle = apiHandler(keysFromEnv({ VOICE_MOCK: '1', STAFF_PASSCODE: 'branch-test', STATS_KEY: 'owner-key' }))
  server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise<void>((done) => server.listen(0, done))
  const address = server.address()
  base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
})
afterAll(() => server.close())

const speak = (headers: Record<string, string>) =>
  fetch(`${base}/api/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ provider: 'openai', text: 'Hello' }) })

describe('the staff passcode', () => {
  it('is needed before the staff console can use the voice', async () => {
    expect((await speak({})).status).toBe(401)
    expect((await speak({ 'X-Assisa-Staff': 'wrong' })).status).toBe(401)
    expect((await speak({ 'X-Assisa-Staff': 'branch-test' })).status).toBe(200)
  })
  it('is not needed by demo guests (they have the guest caps instead)', async () => {
    expect((await speak({ 'X-Assisa-Guest': '1' })).status).toBe(200)
  })
  it('can be checked without spending anything', async () => {
    expect(await (await fetch(`${base}/api/staff/check`)).json()).toEqual({ required: true, ok: false })
    expect(await (await fetch(`${base}/api/staff/check`, { headers: { 'X-Assisa-Staff': 'branch-test' } })).json()).toEqual({ required: true, ok: true })
  })
  it('the demo step counts are for the owner only, with the stats key', async () => {
    const outside = { 'X-Forwarded-For': '203.0.113.9' } // as on a deployment
    expect((await fetch(`${base}/api/demo/stats`, { headers: outside })).status).toBe(404)
    expect((await fetch(`${base}/api/demo/stats?key=owner-key`, { headers: outside })).status).toBe(200)
  })
  it('with no passcode set (a laptop), the staff console works as before', async () => {
    expect(keysFromEnv({}).staffPasscode).toBeUndefined()
  })
})

describe('with no staff sign-in set up at all (no accounts, no passcode)', () => {
  let open: Server
  let at = ''
  beforeAll(async () => {
    const handle = apiHandler(keysFromEnv({ VOICE_MOCK: '1' }))
    open = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
    await new Promise<void>((done) => open.listen(0, done))
    const address = open.address()
    at = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
  })
  afterAll(() => open.close())
  const say = (headers: Record<string, string>) =>
    fetch(`${at}/api/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ provider: 'openai', text: 'Hello' }) })
  const outside = { 'X-Forwarded-For': '203.0.113.9' } // as on a deployment

  it('the paid services answer this machine only: a laptop running the app for itself', async () => {
    expect((await say({})).status).toBe(200)
  })
  it('from anywhere else they stay closed, so leaving out the guest marker opens nothing', async () => {
    expect((await say(outside)).status).toBe(401)
    expect((await fetch(`${at}/api/understand`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...outside }, body: JSON.stringify({ text: 'hello', context: { fields: [] } }) })).status).toBe(401)
  })
  it('demo guests are still served from anywhere, under their caps', async () => {
    expect((await say({ ...outside, 'X-Assisa-Guest': '1' })).status).toBe(200)
  })
})
