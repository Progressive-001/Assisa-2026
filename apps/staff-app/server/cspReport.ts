// What the browser sends when the page policy (scripts/security-headers.mjs) would have blocked
// something: POST /api/csp-report. Only counts are kept: which rule, and which outside host. Never the
// page's address, its text or the code sample the browser may attach.
//
// The counts live in the shared counters (counters.ts: Upstash when connected, else memory), one per
// day, and go after 30 days, so "a week with nothing reported" can be checked from any copy of the
// server. The owner reads them at /api/demo/csp-reports (the same key as the stats page).

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Counters } from './counters.ts'
import { visitorKey } from './guestLimits.ts'
import { json, readBody, visitorOf } from './http.ts'

const MAX_BODY = 8 * 1024
/** Reports one visitor may send in an hour (a page with one blocked source sends a few). */
const PER_HOUR = 60
/** Distinct rule and host pairs kept in one day: past this, more are dropped (never more storage). */
export const MAX_PAIRS = 100
const KEEP_SECONDS = 30 * 86_400
const PREFIX = 'assisa:csp:'
/** Counts the pairs of a day. Can't be mistaken for a pair: a rule is only letters and dashes. */
const PAIRS = '#pairs'

const dayOf = (now: number) => new Date(now).toISOString().slice(0, 10)

/** The rule and the host out of one report, in either format (report-uri's, or the Reporting API's). */
export function readReport(raw: unknown): { rule: string; host: string } | undefined {
  const r = (raw as { 'csp-report'?: unknown })?.['csp-report'] ?? (raw as { body?: unknown })?.body
  if (!r || typeof r !== 'object') return undefined
  const o = r as Record<string, unknown>
  const rule = String(o['effective-directive'] ?? o.effectiveDirective ?? o['violated-directive'] ?? '').split(' ')[0].slice(0, 40)
  if (!/^[a-z-]+$/.test(rule)) return undefined
  const blocked = String(o['blocked-uri'] ?? o.blockedURL ?? '')
  let host = blocked
  if (/^[a-z]+:\/\//i.test(blocked)) {
    try {
      host = new URL(blocked).origin
    } catch {
      host = 'invalid'
    }
  } else if (!['inline', 'eval', 'data', 'blob', 'wasm-eval', 'self'].includes(blocked)) host = blocked ? 'other' : 'none'
  return { rule, host: host.slice(0, 80) }
}

export async function handleCspReport(counters: Counters, req: IncomingMessage, res: ServerResponse, now: () => number = Date.now) {
  if (req.method !== 'POST') {
    res.statusCode = 405
    res.setHeader('Allow', 'POST')
    return void res.end()
  }
  const t = now()
  // Before anything is read: one visitor can't fill the counts, or the server's time, with reports.
  if ((await counters.add(`assisa:csp-rate:${visitorKey(visitorOf(req))}:${Math.floor(t / 3_600_000)}`, 60 * 60)) > PER_HOUR) {
    req.resume()
    return json(res, 429, { error: 'Too many reports' })
  }
  try {
    const body = await readBody(req, MAX_BODY)
    const parsed = JSON.parse(body.toString('utf8'))
    const day = dayOf(t)
    for (const item of Array.isArray(parsed) ? parsed.slice(0, 10) : [parsed]) {
      const seen = readReport(item)
      if (!seen) continue
      const pair = `${seen.rule} ${seen.host}`
      const key = `${PREFIX}${day}:${pair}`
      if ((await counters.read([key]))[0] === 0) {
        // A new pair today: it takes one of the day's places, or it is dropped.
        const place = await counters.add(`${PREFIX}${day}:${PAIRS}`, KEEP_SECONDS)
        if (place > MAX_PAIRS) {
          if (place === MAX_PAIRS + 1) console.warn(`[csp-report] ${MAX_PAIRS} different reports today: the rest are not counted`)
          continue
        }
      }
      const n = await counters.add(key, KEEP_SECONDS)
      if ((n & (n - 1)) === 0) console.info(`[csp-report] ${pair} count=${n}`)
    }
  } catch {
    // Not a report: nothing to count.
  }
  res.statusCode = 204
  res.setHeader('Cache-Control', 'no-store')
  res.end()
}

export type CspDay = { date: string; total: number; pairs: { rule: string; host: string; count: number }[] }

/** The last `days` days of counts (today first), for the owner. Rule and host only. */
export async function cspSummary(counters: Counters, days: number, now = Date.now()): Promise<{ store: Counters['kind']; days: CspDay[] }> {
  const dates = Array.from({ length: days }, (_, i) => dayOf(now - i * 86_400_000))
  const out = await Promise.all(
    dates.map(async (date): Promise<CspDay> => {
      const prefix = `${PREFIX}${date}:`
      const keys = (await counters.keys(prefix)).filter((k) => !k.endsWith(`:${PAIRS}`))
      const counts = await counters.read(keys)
      const pairs = keys
        .map((k, i) => {
          const [rule, ...host] = k.slice(prefix.length).split(' ')
          return { rule, host: host.join(' '), count: counts[i] }
        })
        .sort((a, b) => b.count - a.count || (a.rule + a.host).localeCompare(b.rule + b.host))
      return { date, total: pairs.reduce((sum, p) => sum + p.count, 0), pairs }
    }),
  )
  return { store: counters.kind, days: out }
}
