// How the owner opens the demo dashboard (/api/demo/stats, /api/demo/feedback.csv) on a deployment:
// with STATS_KEY, and never in the address, where it ends up in browser history, server logs and
// anything the page links to. The key may come:
//
//   · in the `X-Stats-Key` header, or `Authorization: Bearer <key>` (a script, curl);
//   · in the body of a POST (the small sign-in form below, or JSON `{ "key": "…" }`). The form answers
//     with a cookie (HttpOnly, SameSite=Strict, only for /api/demo) holding a one-way code of the key,
//     never the key, so the page's own links and its loader work without it in the address;
//   · for one more release, in the address (`?key=`): it still works, and each use is warned about
//     in the server's log (never with the key in it) and in the browser console (the page).
//
// The key is never written to a log, in any form.

import { createHash, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { readBody } from './http.ts'
import { isLocalHost } from './staffSession.ts'

export const STATS_COOKIE = 'assisa_stats'
/** How the owner is told the address form is on its way out (the server's log, and the page's console). */
export const URL_KEY_WARNING = 'STATS_KEY was sent in the address. Send it in the X-Stats-Key header, or sign in on the page: the address form stops working in the next release.'

const sha = (v: string) => createHash('sha256').update(v).digest()
const same = (a: string, b: string) => timingSafeEqual(sha(a), sha(b))
/** What the cookie holds: a one-way code of the key. */
const codeOf = (key: string) => createHash('sha256').update(`assisa-stats|${key}`).digest('hex')

export type StatsAccess = {
  /** The right key was given, one way or another. */
  ok: boolean
  /** Where it came from (when `ok`). */
  via?: 'header' | 'body' | 'cookie' | 'url'
  /** The key came from the sign-in form: the answer is a cookie and a redirect. */
  form?: boolean
  /** The key to use for the page's links (only the address form carries it: the others need none). */
  inUrl?: string
}

function cookieOf(req: IncomingMessage, name: string): string | undefined {
  for (const part of String(req.headers.cookie ?? '').split(';')) {
    const at = part.indexOf('=')
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim()
  }
  return undefined
}

/** Whether, and how, the request gave the right key. Reads a POST's body (small, never kept). */
export async function statsAccess(req: IncomingMessage, query: URLSearchParams, expected: string | undefined): Promise<StatsAccess> {
  if (!expected) return { ok: false }
  const header = req.headers['x-stats-key']
  const bearer = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization ?? ''))?.[1]
  const given = typeof header === 'string' && header ? header : bearer
  if (given) return same(given, expected) ? { ok: true, via: 'header' } : { ok: false }
  if (req.method === 'POST') {
    const raw = (await readBody(req, 2048).catch(() => Buffer.alloc(0))).toString('utf8')
    const form = /^application\/x-www-form-urlencoded\b/i.test(String(req.headers['content-type'] ?? ''))
    let key = ''
    try {
      key = form ? (new URLSearchParams(raw).get('key') ?? '') : String((JSON.parse(raw || '{}') as { key?: unknown }).key ?? '')
    } catch {
      key = ''
    }
    return key && same(key, expected) ? { ok: true, via: 'body', form } : { ok: false }
  }
  const code = cookieOf(req, STATS_COOKIE)
  if (code && same(code, codeOf(expected))) return { ok: true, via: 'cookie' }
  const inUrl = query.get('key') ?? ''
  if (inUrl && same(inUrl, expected)) return { ok: true, via: 'url', inUrl }
  return { ok: false }
}

/** The cookie that keeps the owner signed in to the dashboard, for a working day. */
export const statsCookie = (req: IncomingMessage, expected: string) =>
  [`${STATS_COOKIE}=${codeOf(expected)}`, 'Path=/api/demo', 'HttpOnly', 'SameSite=Strict', ...(isLocalHost(req) ? [] : ['Secure']), 'Max-Age=28800'].join('; ')

let warned = false
/** The address form was used: said in the server's log, once for each time this copy of the server
 *  starts (never with the key). */
export function warnUrlKey(warn: (m: string) => void = (m) => console.warn(m)) {
  if (warned) return
  warned = true
  warn(`[stats] ${URL_KEY_WARNING}`)
}
/** For tests. */
export const forgetUrlKeyWarning = () => void (warned = false)

/** The sign-in form (for a browser: it cannot send a header). Nothing but a box for the key. */
export function signInPage(res: ServerResponse, nonce: string) {
  res.statusCode = 200
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Robots-Tag', 'noindex')
  res.setHeader('Content-Security-Policy', `default-src 'none'; style-src 'nonce-${nonce}'; form-action 'self'; base-uri 'none'`)
  res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Assisa demo numbers</title>
<style nonce="${nonce}">body{font:16px/1.5 system-ui,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;background:#f6f5f1;color:#1b1b18}form{display:grid;gap:12px;width:min(22rem,90vw)}label{font-weight:600}input,button{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #bbb}button{background:#1b1b18;color:#fff;cursor:pointer}</style></head>
<body><form method="post" action="/api/demo/stats"><label for="key">Key for the demo numbers</label><input id="key" name="key" type="password" autocomplete="off" required autofocus><button type="submit">Open</button></form></body></html>`)
}
