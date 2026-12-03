// What the browser sends when the page policy (scripts/security-headers.mjs) would have blocked
// something: POST /api/csp-report. Only counts are kept: which rule, and which outside host. Never the
// page's address, its text or the code sample the browser may attach, and nothing is stored: the counts
// are written to the server log (first time a pair is seen, then each time the count doubles).

import type { IncomingMessage, ServerResponse } from 'node:http'
import { readBody } from './http.ts'

const MAX_BODY = 8 * 1024
const MAX_PAIRS = 100

const counts = new Map<string, number>()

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

export async function handleCspReport(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') {
    res.statusCode = 405
    res.setHeader('Allow', 'POST')
    return void res.end()
  }
  try {
    const body = await readBody(req, MAX_BODY)
    const parsed = JSON.parse(body.toString('utf8'))
    for (const item of Array.isArray(parsed) ? parsed.slice(0, 10) : [parsed]) {
      const seen = readReport(item)
      if (!seen) continue
      const key = `${seen.rule} ${seen.host}`
      if (!counts.has(key) && counts.size >= MAX_PAIRS) continue
      const n = (counts.get(key) ?? 0) + 1
      counts.set(key, n)
      if ((n & (n - 1)) === 0) console.info(`[csp-report] ${key} count=${n}`)
    }
  } catch {
    // Not a report: nothing to count.
  }
  res.statusCode = 204
  res.setHeader('Cache-Control', 'no-store')
  res.end()
}

/** For tests. */
export const cspCounts = () => new Map(counts)
