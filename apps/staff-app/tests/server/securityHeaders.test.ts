// The security headers the staff app sends on Vercel (scripts/security-headers.mjs, laid into the
// routes by scripts/vercel-output.mjs), and the small endpoint that counts policy reports. Nothing is
// built or fetched: the routes are the ones the build writes (scripts/vercel-routes.mjs), read as data,
// and a throwaway server stands in for the API.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { LISTENING_POLICY, LISTENING_WORKER, MODEL_HOSTS } from '../../scripts/listening-policy.mjs'
import { COMMON_HEADERS, PERMISSIONS_POLICY, REPORT_PATH, countInlineScripts, inlineScriptHashes, pagePolicy } from '../../scripts/security-headers.mjs'
import { outputRoutes } from '../../scripts/vercel-routes.mjs'
import { MAX_PAIRS, cspSummary, readReport } from '../../server/cspReport.ts'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'

const indexHtml = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
const hashes = inlineScriptHashes(indexHtml)
const routes = outputRoutes(indexHtml)
const pageRoute = routes.find((r) => r.headers && 'Content-Security-Policy-Report-Only' in r.headers)!
const csp = pageRoute.headers!['Content-Security-Policy-Report-Only']
const sources = (directive: string) => csp.split('; ').find((d) => d.startsWith(`${directive} `))!.split(' ').slice(1)

describe('headers on every route', () => {
  const all = { ...routes.find((r) => r.src === '/(.*)')!, headers: routes[0].headers! }

  it('sends the security headers on everything, and carries on to the next route', () => {
    expect(all.continue).toBe(true)
    expect(all.headers['Strict-Transport-Security']).toBe('max-age=31536000; includeSubDomains')
    expect(all.headers['X-Content-Type-Options']).toBe('nosniff')
    expect(all.headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin')
    expect(all.headers['X-Frame-Options']).toBe('DENY')
    expect(all.headers['Permissions-Policy']).toBe(PERMISSIONS_POLICY)
  })

  it('lets only this app use the microphone, and turns off what the app never uses', () => {
    const policy = Object.fromEntries(PERMISSIONS_POLICY.split(', ').map((p) => p.split('=') as [string, string]))
    expect(policy.microphone).toBe('(self)')
    for (const off of ['camera', 'geolocation', 'payment', 'usb']) expect(policy[off]).toBe('()')
  })

  it('keeps the isolation that private listening needs', () => {
    expect(all.headers['Cross-Origin-Opener-Policy']).toBe('same-origin')
    expect(all.headers['Cross-Origin-Embedder-Policy']).toBe('credentialless')
    expect(COMMON_HEADERS['Cross-Origin-Opener-Policy']).toBe('same-origin')
  })
})

describe('the page policy', () => {
  it('is report-only, never enforced, on every page and not on the API', () => {
    // The page policy is never enforced: the only enforced policy is the listening worker's.
    expect(routes.filter((r) => r.headers && 'Content-Security-Policy' in r.headers).map((r) => r.src)).toEqual([LISTENING_WORKER])
    const hit = (path: string) => new RegExp(pageRoute.src!).test(path)
    for (const path of ['/', '/try', '/kiosk', '/requests/abc', '/form-first/try', '/assets/index-x.js']) expect(hit(path)).toBe(true)
    expect(hit('/api/understand')).toBe(false)
  })

  it('allows this app, WebAssembly, the model hosts and the form reader, and no other outside host', () => {
    expect(sources('default-src')).toEqual(["'self'"])
    expect(sources('script-src')).toEqual(expect.arrayContaining(["'self'", "'wasm-unsafe-eval'", 'https://cdn.jsdelivr.net']))
    expect(sources('connect-src')).toEqual(expect.arrayContaining(["'self'", ...MODEL_HOSTS, 'https://cdn.jsdelivr.net']))
    expect(sources('worker-src')).toEqual(["'self'", 'blob:'])
    expect(sources('img-src')).toEqual(expect.arrayContaining(["'self'", 'data:', 'blob:']))
    expect(sources('media-src')).toEqual(expect.arrayContaining(["'self'", 'data:', 'blob:']))
    const outside = [...csp.matchAll(/https?:\/\/[^\s;]+/g)].map((m) => m[0]).filter((h) => !h.includes('/api/'))
    expect(new Set(outside)).toEqual(new Set([...MODEL_HOSTS, 'https://cdn.jsdelivr.net']))
  })

  it('refuses framing, other bases and other form targets, and allows no unsafe scripts', () => {
    expect(sources('frame-ancestors')).toEqual(["'none'"])
    expect(sources('base-uri')).toEqual(["'self'"])
    expect(sources('form-action')).toEqual(["'self'"])
    expect(sources('object-src')).toEqual(["'none'"])
    expect(sources('script-src')).not.toContain("'unsafe-inline'")
    expect(sources('script-src')).not.toContain("'unsafe-eval'")
  })

  it("allows index.html's two inline scripts by hash, and reports to the counting endpoint", () => {
    expect(hashes).toHaveLength(2)
    for (const h of hashes) expect(sources('script-src')).toContain(h)
    expect(pagePolicy()).not.toContain('sha256-')
    expect(sources('report-uri')).toEqual([REPORT_PATH])
  })
})

describe('the routes the build writes', () => {
  const at = (pick: (r: (typeof routes)[number]) => boolean) => routes.findIndex(pick)

  it('put the security headers first, so every path gets them, the API included', () => {
    expect(routes[0].src).toBe('/(.*)')
    expect(routes[0].headers).toEqual(COMMON_HEADERS)
    for (const path of ['/', '/try', '/api/understand', '/voice/abc.pcm', '/assets/x.js']) expect(new RegExp(routes[0].src!).test(path)).toBe(true)
    // Every route that sets headers carries on, and comes before the routes that send the request on.
    const sends = at((r) => 'dest' in r || 'handle' in r)
    routes.slice(0, sends).forEach((r) => expect(r.continue).toBe(true))
    expect(routes.slice(sends).some((r) => 'headers' in r)).toBe(false)
  })

  it('give the listening worker its own enforced policy, after the page policy, and never overridden', () => {
    expect(LISTENING_POLICY).toContain("default-src 'none'")
    expect(LISTENING_POLICY).toContain("'wasm-unsafe-eval'")
    const worker = at((r) => r.src === LISTENING_WORKER)
    expect(routes[worker].headers).toEqual({ 'Content-Security-Policy': LISTENING_POLICY })
    expect(worker).toBeGreaterThan(routes.indexOf(pageRoute))
    // The only route that enforces a policy, so no later route changes it.
    expect(routes.filter((r) => r.headers && 'Content-Security-Policy' in r.headers)).toHaveLength(1)
    expect(new RegExp(LISTENING_WORKER).test('/assets/whisper.worker-abc123.js')).toBe(true)
  })

  it('send /api to the function before the page fallbacks, and keep the cache rules for recordings', () => {
    const api = at((r) => r.src === '^/api/(.*)$')
    const files = at((r) => r.handle === 'filesystem')
    const formFirst = at((r) => r.src === '^/form-first(?:/.*)?$')
    const fallback = at((r) => r.src === '/(.*)' && r.dest === '/index.html')
    expect(api).toBeGreaterThan(at((r) => r.src === LISTENING_WORKER))
    expect(api).toBeLessThan(files)
    expect(files).toBeLessThan(formFirst)
    expect(formFirst).toBeLessThan(fallback)
    expect(fallback).toBe(routes.length - 1)
    const kept = routes.find((r) => r.headers?.['Cache-Control']?.startsWith('public'))!
    const listed = routes.find((r) => r.headers?.['Cache-Control'] === 'no-cache')!
    expect(new RegExp(kept.src!).test('/voice/abc123.adpcm')).toBe(true)
    expect(new RegExp(kept.src!).test('/voice/index.json')).toBe(false)
    expect(new RegExp(listed.src!).test('/voice/index.json')).toBe(true)
    expect(new RegExp(listed.src!).test('/voice/indexXjson')).toBe(false)
  })
})

describe('the inline script hashes', () => {
  it('hash the script as the browser reads it: a file saved with CRLF gives the same hash as LF', () => {
    const body = '\nconst a = 1\nconst b = 2\n'
    const lf = `<script>${body}</script>`
    const crlf = lf.replace(/\n/g, '\r\n')
    const cr = lf.replace(/\n/g, '\r')
    expect(inlineScriptHashes(crlf)).toEqual(inlineScriptHashes(lf))
    expect(inlineScriptHashes(cr)).toEqual(inlineScriptHashes(lf))
    expect(inlineScriptHashes(lf)).toEqual([`'sha256-${createHash('sha256').update(body).digest('base64')}'`])
  })

  it('are exactly the scripts index.html has, and the build says so when they are not', () => {
    expect(countInlineScripts(indexHtml)).toBe(2)
    expect(hashes).toHaveLength(2)
    expect(() => outputRoutes(`${indexHtml}<script>alert(1)</script>`)).toThrow(/3 inline script\(s\) and 3 hash/)
    expect(() => outputRoutes(indexHtml.replace(/<script>[\s\S]*?<\/script>/, ''))).toThrow(/1 inline script\(s\)/)
    expect(() => outputRoutes('<script src="/a.js"></script>')).toThrow(/0 inline script\(s\)/)
  })
})

describe('the API', () => {
  let live: Server
  let base: string
  const keys = keysFromEnv({ VOICE_MOCK: '1', STATS_KEY: 'owner-key' })
  beforeAll(async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const handle = apiHandler(keys)
    live = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
    await new Promise<void>((done) => live.listen(0, done))
    const a = live.address()
    base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`
  })
  afterAll(() => {
    live.close()
    vi.restoreAllMocks()
  })

  const send = (visitor: string, body: unknown) =>
    fetch(`${base}${REPORT_PATH}`, { method: 'POST', headers: { 'Content-Type': 'application/csp-report', 'x-forwarded-for': visitor }, body: typeof body === 'string' ? body : JSON.stringify(body) })
  const report = (host: string, rule = 'connect-src') => ({ 'csp-report': { 'document-uri': 'https://x.test/requests/12?name=Ada', 'effective-directive': rule, 'blocked-uri': host, 'script-sample': 'a customer said' } })
  const today = async () => (await cspSummary(keys.counters!, 1)).days[0]

  it('answers in JSON with no-store and nosniff', async () => {
    const r = await fetch(`${base}/api/voice/status`)
    expect(r.status).toBe(200)
    expect(r.headers.get('cache-control')).toBe('no-store')
    expect(r.headers.get('x-content-type-options')).toBe('nosniff')
  })

  it('counts a policy report by rule and host only, in the shared counters, keeping nothing else', async () => {
    const one = report('https://tracker.example/path?q=secret')
    expect((await send('10.0.0.1', one)).status).toBe(204)
    await send('10.0.0.1', one)
    const day = await today()
    expect(day.pairs).toEqual([{ rule: 'connect-src', host: 'https://tracker.example', count: 2 }])
    expect(day.total).toBe(2)
    expect(JSON.stringify(day)).not.toMatch(/secret|Ada|customer|requests/)
    // Every key the counters hold is a rule and host with a date, never page content.
    expect((await keys.counters!.keys('assisa:csp:')).join(' ')).not.toMatch(/secret|Ada|customer|requests/)
    expect((await fetch(`${base}${REPORT_PATH}`)).status).toBe(405)
    expect((await send('10.0.0.1', 'not json')).status).toBe(204)
  })

  it('shows the owner the counts, and only with the key (the same sign-in as the stats pages)', async () => {
    const asked = (qs: string, headers: Record<string, string> = {}) => fetch(`${base}/api/demo/csp-reports${qs}`, { headers: { 'x-forwarded-for': '10.0.0.9', ...headers } })
    expect((await asked('')).status).toBe(404)
    expect((await asked('?key=wrong')).status).toBe(401)
    expect((await asked('', { 'x-stats-key': 'wrong' })).status).toBe(401)
    const byHeader = await asked('?days=3', { 'x-stats-key': 'owner-key' })
    expect(byHeader.status).toBe(200)
    expect(byHeader.headers.get('cache-control')).toBe('no-store')
    const r = await asked('?key=owner-key&days=3')
    expect(r.status).toBe(200)
    const body = (await r.json()) as { store: string; days: { date: string; total: number }[] }
    expect(body.store).toBe('memory')
    expect(body.days).toHaveLength(3)
    expect(body.days[0].total).toBeGreaterThanOrEqual(2)
  })

  it('stops one visitor after an hour’s worth of reports, without counting more', async () => {
    const spam = report('https://noisy.example')
    let last = 0
    for (let i = 0; i < 61; i++) last = (await send('10.0.0.2', spam)).status
    expect(last).toBe(429)
    expect((await today()).pairs.find((p) => p.host === 'https://noisy.example')?.count).toBe(60)
    // Someone else is not held back.
    expect((await send('10.0.0.3', spam)).status).toBe(204)
  })

  it('keeps the rule and host pairs of a day to a limit, and says so once', async () => {
    const warn = vi.mocked(console.warn)
    warn.mockClear()
    const known = (await today()).pairs.length
    for (let i = 0; i < MAX_PAIRS - known + 5; i++) await send(`10.1.${Math.floor(i / 50)}.${i % 50}`, report(`https://new-${i}.example`))
    const day = await today()
    expect(day.pairs).toHaveLength(MAX_PAIRS)
    expect(warn.mock.calls.filter((c) => String(c[0]).includes('csp-report'))).toHaveLength(1)
    // A pair already counted still counts.
    const before = day.pairs.find((p) => p.host === 'https://tracker.example')!.count
    await send('10.2.0.1', report('https://tracker.example'))
    expect((await today()).pairs.find((p) => p.host === 'https://tracker.example')!.count).toBe(before + 1)
  })

  it('refuses a body over 8 KB without counting it', async () => {
    const before = (await today()).total
    // The connection is dropped once the body passes the limit, so the sender may see an error.
    await send('10.3.0.1', { 'csp-report': { 'effective-directive': 'img-src', 'blocked-uri': 'https://big.example', pad: 'x'.repeat(9000) } }).catch(() => {})
    expect((await today()).total).toBe(before)
  })

  it('reads both report formats, and ignores what is not a report', () => {
    expect(readReport({ body: { effectiveDirective: 'script-src-elem', blockedURL: 'inline' } })).toEqual({ rule: 'script-src-elem', host: 'inline' })
    expect(readReport({ 'csp-report': { 'violated-directive': "img-src 'self'", 'blocked-uri': 'https://a.example/x.png' } })).toEqual({ rule: 'img-src', host: 'https://a.example' })
    expect(readReport({ hello: 1 })).toBeUndefined()
    expect(readReport('x')).toBeUndefined()
  })
})
