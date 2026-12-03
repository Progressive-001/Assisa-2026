// The security headers the staff app sends on Vercel (scripts/security-headers.mjs, laid into the
// routes by scripts/vercel-output.mjs), and the small endpoint that counts policy reports. Nothing is
// built or fetched: the routes are read as data, and a throwaway server stands in for the API.
import { readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { LISTENING_POLICY, LISTENING_WORKER, MODEL_HOSTS } from '../../scripts/listening-policy.mjs'
import { COMMON_HEADERS, PERMISSIONS_POLICY, REPORT_PATH, headerRoutes, inlineScriptHashes, pagePolicy } from '../../scripts/security-headers.mjs'
import { cspCounts, readReport } from '../../server/cspReport.ts'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'

const indexHtml = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
const hashes = inlineScriptHashes(indexHtml)
const routes = headerRoutes(hashes)
const pageRoute = routes.find((r) => 'Content-Security-Policy-Report-Only' in r.headers)!
const csp = pageRoute.headers['Content-Security-Policy-Report-Only']
const sources = (directive: string) => csp.split('; ').find((d) => d.startsWith(`${directive} `))!.split(' ').slice(1)

describe('headers on every route', () => {
  const all = routes.find((r) => r.src === '/(.*)')!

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
    expect(routes.some((r) => 'Content-Security-Policy' in r.headers)).toBe(false)
    const hit = (path: string) => new RegExp(pageRoute.src).test(path)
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

describe('the listening worker', () => {
  it('still has its own, stricter policy, enforced', () => {
    expect(LISTENING_POLICY).toContain("default-src 'none'")
    expect(LISTENING_POLICY).toContain("'wasm-unsafe-eval'")
    // vercel-output.mjs adds this route after the header routes; it is the file the policy belongs to.
    const build = readFileSync(new URL('../../scripts/vercel-output.mjs', import.meta.url), 'utf8')
    expect(build).toContain("{ src: LISTENING_WORKER, headers: { 'Content-Security-Policy': LISTENING_POLICY }")
    expect(new RegExp(LISTENING_WORKER).test('/assets/whisper.worker-abc123.js')).toBe(true)
  })
})

describe('the API', () => {
  let live: Server
  let base: string
  beforeAll(async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    const handle = apiHandler(keysFromEnv({ VOICE_MOCK: '1' }))
    live = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
    await new Promise<void>((done) => live.listen(0, done))
    const a = live.address()
    base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`
  })
  afterAll(() => {
    live.close()
    vi.restoreAllMocks()
  })

  it('answers in JSON with no-store and nosniff', async () => {
    const r = await fetch(`${base}/api/voice/status`)
    expect(r.status).toBe(200)
    expect(r.headers.get('cache-control')).toBe('no-store')
    expect(r.headers.get('x-content-type-options')).toBe('nosniff')
  })

  it('counts a policy report by rule and host only, keeping nothing else', async () => {
    const report = { 'csp-report': { 'document-uri': 'https://x.test/requests/12?name=Ada', 'effective-directive': 'connect-src', 'blocked-uri': 'https://tracker.example/path?q=secret', 'script-sample': 'a customer said' } }
    const post = () => fetch(`${base}${REPORT_PATH}`, { method: 'POST', headers: { 'Content-Type': 'application/csp-report' }, body: JSON.stringify(report) })
    expect((await post()).status).toBe(204)
    await post()
    expect(cspCounts().get('connect-src https://tracker.example')).toBe(2)
    expect([...cspCounts().keys()].join(' ')).not.toMatch(/secret|Ada|customer/)
    expect((await fetch(`${base}${REPORT_PATH}`)).status).toBe(405)
    expect((await fetch(`${base}${REPORT_PATH}`, { method: 'POST', body: 'not json' })).status).toBe(204)
  })

  it('reads both report formats, and ignores what is not a report', () => {
    expect(readReport({ body: { effectiveDirective: 'script-src-elem', blockedURL: 'inline' } })).toEqual({ rule: 'script-src-elem', host: 'inline' })
    expect(readReport({ 'csp-report': { 'violated-directive': "img-src 'self'", 'blocked-uri': 'https://a.example/x.png' } })).toEqual({ rule: 'img-src', host: 'https://a.example' })
    expect(readReport({ hello: 1 })).toBeUndefined()
    expect(readReport('x')).toBeUndefined()
  })
})
