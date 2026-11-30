// "Read it to me" and the server, in Bank Privacy Mode: a reading is joined on the tablet from her
// recorded pieces, so the server is asked for nothing new. If a changed browser sent the joined words
// (or a single piece) to be said, the server refuses them: the pieces are not approved lines, so a
// number or a name said as words can't get out that way. Her new fixed line offering it is said, as
// any of her lines. The outside voice is a stand-in; every detail here is made up.
import { createServer, type Server } from 'node:http'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { hashPassword } from '../../server/staffAccounts.ts'
import { staffAuthFromEnv } from '../../server/staffAuth.ts'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { EN } from '../../src/features/language/lines/en.ts'
import { PCM } from '../../src/features/language/lines/pcm.ts'
import { reading, wordsOf } from '../../src/features/voice/readAloud/join.ts'

const realFetch = globalThis.fetch
const outside = { 'X-Forwarded-For': '203.0.113.9' }
let calls: string[] = []
const servers: Server[] = []
const PASSWORD = 'synthetic-pass-read-1'

beforeAll(() => {
  vi.spyOn(console, 'info').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (target: string | URL | Request, init?: RequestInit) => {
    const url = String(target instanceof Request ? target.url : target)
    if (url.startsWith('http://127.0.0.1')) return realFetch(target, init)
    calls.push(String(init?.body ?? ''))
    if (url.startsWith('https://api.openai.com/')) return new Response(new Uint8Array([0, 0, 1, 0]), { status: 200 })
    throw new Error(`No network in tests: ${url}`)
  })
})
afterEach(() => void (calls = []))
afterAll(() => {
  for (const server of servers) server.close()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function bankServer() {
  const staff = await staffAuthFromEnv(
    {
      STAFF_ACCOUNTS: JSON.stringify([{ email: 'c.three@examplebank.com', name: 'C. Three', branch: 'Yaba Branch', role: 'staff', password: await hashPassword(PASSWORD) }]),
      ALLOWED_STAFF_DOMAINS: 'examplebank.com',
      STAFF_SESSION_SECRET: 'test-only-secret-not-real-0123456789abcdef',
    },
    () => {},
  )
  const handle = apiHandler({ ...keysFromEnv({ OPENAI_API_KEY: 'stand-in', OPENAI_SPEECH: 'speech', GUEST_LIMITS: 'off' }), staff })
  const server = createServer((req, res) =>
    handle(req, res, () => {
      res.statusCode = 404
      res.end()
    }),
  )
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  servers.push(server)
  const address = server.address()
  const base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
  const signed = await realFetch(`${base}/api/staff/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'c.three@examplebank.com', password: PASSWORD, kiosk: true }) })
  expect(signed.status).toBe(200)
  return { base, who: { Cookie: String(signed.headers.get('set-cookie')).split(';')[0] } }
}

const tts = (base: string, who: Record<string, string>, text: string, language?: string) =>
  realFetch(`${base}/api/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...outside, ...who }, body: JSON.stringify({ provider: 'openai', voice: 'marin', text, ...(language ? { language } : {}) }) })

describe('Bank Privacy Mode: a reading never goes to the server to be said', () => {
  let base = ''
  let who: Record<string, string> = {}
  beforeAll(async () => {
    ;({ base, who } = await bankServer())
  })

  it('the joined words of a reading, or any single piece, are refused and sent nowhere', async () => {
    const plan = reading(
      [
        { kind: 'name', value: 'Oyerinde Emmanuel' },
        { kind: 'phone', value: '09020445004' },
        { kind: 'amount', value: '250500' },
        { kind: 'date', value: '2026-11-25' },
      ],
      { ask: true, today: new Date(2026, 10, 27) },
    ).steps
    for (const language of ['en', 'pcm'] as const) {
      const pieces = Object.values((language === 'pcm' ? PCM : EN).pieces)
      // The whole reading, each detail's part, and a handful of single pieces (a digit, a letter, a month).
      const texts = [wordsOf(plan, language), 'five double zero four', 'O Y E R I N D E', ...pieces.filter((p) => /^(five|zero|double|A|O|zed|of November|the twenty-fifth|naira|thousand)$/.test(p))]
      for (const text of texts) {
        const res = await tts(base, who, text, language === 'pcm' ? 'pcm' : undefined)
        expect(res.status, text).toBe(403)
      }
    }
    expect(calls).toEqual([])
  })

  it('her fixed line offering it is said like any of her lines, with only its own words sent', async () => {
    for (const [L, language] of [
      [EN, undefined],
      [PCM, 'pcm'],
    ] as const) {
      calls = []
      const res = await tts(base, who, L.readItOffer, language)
      expect(res.status, L.readItOffer).toBe(200)
      expect(calls).toHaveLength(1)
      expect(JSON.parse(calls[0])).toMatchObject({ input: L.readItOffer })
    }
  })
})
