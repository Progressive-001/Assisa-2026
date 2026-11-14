// What reading uploaded forms uses: how many forms staff upload, and the tokens and dollars each
// reading costs (OpenAI's usage, priced with prices.ts). A reading that fails still costs what it
// used, so it is counted too. For the demo dashboard ("Forms", formUsagePage.ts).
//
// Kept for each reading: when, whether it worked, the form's name (or the file's, if it wasn't
// read), who uploaded it, how many pages, the model, the tokens and dollars, and how long it took.
// A blank form holds no one's details, so nothing personal is kept. Practice readings (VOICE_MOCK=1)
// spend nothing: kept apart and shown as practice.
//
// Upstash when connected (the last MAX_KEPT readings, and all-time totals), else memory.

import { upstashFromEnv } from './counters.ts'
import type { Space } from './demoStats.ts'

export type FormReading = {
  at: number
  ok: boolean
  /** "pidgin": not a reading but the form's questions written in Pidgin (formPidgin.ts), after it was
   *  read. Its tokens and dollars count with the readings; it is not another form uploaded. */
  step?: 'pidgin'
  /** The form's name as read, or the file's name when it wasn't read. */
  name: string
  /** The staff member who uploaded it. */
  by: string
  pages: number
  model: string
  /** Tokens: in (not cached), in from the cache, and out (the reading's own thinking included). */
  textIn: number
  cachedIn: number
  textOut: number
  /** Undefined: no usage report (no reply in time), or a model with no price. */
  dollars?: number
  seconds: number
  practice: boolean
  /** Why it didn't work, in a few words. */
  why?: string
  /** The questions found in all, and on each page (page 1 first): a page with none may have been
   *  skipped. None for a Word document, which has no pages. */
  questions?: number
  perPage?: number[]
}

export type FormUsageTotals = { readings: number; ok: number; pages: number; tokens: number; micro: number }

export type FormUsageStore = {
  add(space: Space, reading: FormReading): Promise<void>
  /** The latest readings, newest first, and the all-time totals (real readings only). */
  summary(space: Space): Promise<{ recent: FormReading[]; totals: FormUsageTotals }>
}

const MAX_KEPT = 1000
const EMPTY: FormUsageTotals = { readings: 0, ok: 0, pages: 0, tokens: 0, micro: 0 }

const key = (space: Space) => `assisa:forms:usage:${space}`

/** What a reading adds to the all-time totals (practice adds nothing: it spent nothing). Writing the
 *  Pidgin adds what it spent, not a form. */
function addTo(t: FormUsageTotals, r: FormReading): FormUsageTotals {
  if (r.practice) return t
  const form = r.step !== 'pidgin'
  return {
    readings: t.readings + (form ? 1 : 0),
    ok: t.ok + (form && r.ok ? 1 : 0),
    pages: t.pages + (form ? r.pages : 0),
    tokens: t.tokens + r.textIn + r.cachedIn + r.textOut,
    micro: t.micro + Math.round((r.dollars ?? 0) * 1_000_000),
  }
}

export function memoryFormUsage(): FormUsageStore {
  const lists = new Map<Space, FormReading[]>()
  const totals = new Map<Space, FormUsageTotals>()
  return {
    async add(space, reading) {
      lists.set(space, [{ ...reading }, ...(lists.get(space) ?? [])].slice(0, MAX_KEPT))
      totals.set(space, addTo(totals.get(space) ?? EMPTY, reading))
    },
    async summary(space) {
      return { recent: (lists.get(space) ?? []).map((r) => ({ ...r })), totals: { ...(totals.get(space) ?? EMPTY) } }
    },
  }
}

export function upstashFormUsage(url: string, token: string): FormUsageStore {
  const base = url.replace(/\/$/, '')
  const call = async (commands: (string | number)[][]) => {
    const response = await fetch(`${base}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands.map((c) => c.map(String))),
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) throw new Error(`Upstash status ${response.status}`)
    const out = (await response.json()) as { result?: unknown; error?: string }[]
    const failed = Array.isArray(out) ? out.find((o) => o?.error) : { error: 'unexpected reply' }
    if (failed) throw new Error(`Upstash: ${failed.error}`)
    return out.map((o) => o.result)
  }
  return {
    async add(space, reading) {
      const t = addTo(EMPTY, reading)
      await call([
        ['LPUSH', key(space), JSON.stringify(reading)],
        ['LTRIM', key(space), 0, MAX_KEPT - 1],
        ...(reading.practice
          ? []
          : [
              ['HINCRBY', `${key(space)}:totals`, 'readings', t.readings],
              ['HINCRBY', `${key(space)}:totals`, 'ok', t.ok],
              ['HINCRBY', `${key(space)}:totals`, 'pages', t.pages],
              ['HINCRBY', `${key(space)}:totals`, 'tokens', t.tokens],
              ['HINCRBY', `${key(space)}:totals`, 'micro', t.micro],
            ]),
      ])
    },
    async summary(space) {
      const [rows, flat] = await call([
        ['LRANGE', key(space), 0, MAX_KEPT - 1],
        ['HGETALL', `${key(space)}:totals`],
      ])
      const recent = (Array.isArray(rows) ? rows : []).flatMap((row) => {
        try {
          const r = JSON.parse(String(row)) as FormReading
          return r && typeof r.at === 'number' ? [r] : []
        } catch {
          return []
        }
      })
      const pairs = Array.isArray(flat) ? flat : []
      const got: Record<string, number> = {}
      for (let i = 0; i + 1 < pairs.length; i += 2) got[String(pairs[i])] = Number(pairs[i + 1]) || 0
      return { recent, totals: { readings: got.readings ?? 0, ok: got.ok ?? 0, pages: got.pages ?? 0, tokens: got.tokens ?? 0, micro: got.micro ?? 0 } }
    },
  }
}

export function formUsageFromEnv(env: Record<string, string | undefined>): FormUsageStore {
  const upstash = upstashFromEnv(env)
  return upstash ? upstashFormUsage(upstash.url, upstash.token) : memoryFormUsage()
}

// ── What the dashboard shows ──

export type FormUsageReport = {
  days: number
  /** This period, real readings only. */
  period: { readings: number; ok: number; failed: number; pages: number; textIn: number; cachedIn: number; textOut: number; dollars: number; unpriced: number; perForm?: number; tokensPerForm?: number; seconds?: number }
  allTime: { readings: number; ok: number; pages: number; tokens: number; dollars: number }
  /** Practice readings this period (nothing spent). */
  practice: number
  /** The latest readings, newest first (practice ones too, marked). */
  latest: FormReading[]
}

export function formUsageReport(summary: { recent: FormReading[]; totals: FormUsageTotals }, days: number, now = Date.now()): FormUsageReport {
  const from = now - days * 86_400_000
  const inPeriod = summary.recent.filter((r) => r.at >= from)
  const real = inPeriod.filter((r) => !r.practice)
  // The forms read (the Pidgin written for them is spent on those forms, so its cost counts too).
  const forms = real.filter((r) => r.step !== 'pidgin')
  const ok = forms.filter((r) => r.ok)
  const sum = (list: FormReading[], f: (r: FormReading) => number) => list.reduce((n, r) => n + f(r), 0)
  const dollars = sum(real, (r) => r.dollars ?? 0)
  const tokens = sum(real, (r) => r.textIn + r.cachedIn + r.textOut)
  return {
    days,
    period: {
      readings: forms.length,
      ok: ok.length,
      failed: forms.length - ok.length,
      pages: sum(ok, (r) => r.pages),
      textIn: sum(real, (r) => r.textIn),
      cachedIn: sum(real, (r) => r.cachedIn),
      textOut: sum(real, (r) => r.textOut),
      dollars,
      unpriced: real.filter((r) => r.dollars === undefined).length,
      // Per form read: everything spent (failed readings included), over the forms that came of it.
      perForm: ok.length ? dollars / ok.length : undefined,
      tokensPerForm: ok.length ? tokens / ok.length : undefined,
      seconds: ok.length ? sum(ok, (r) => r.seconds) / ok.length : undefined,
    },
    allTime: { readings: summary.totals.readings, ok: summary.totals.ok, pages: summary.totals.pages, tokens: summary.totals.tokens, dollars: summary.totals.micro / 1_000_000 },
    practice: inPeriod.filter((r) => r.practice && r.step !== 'pidgin').length,
    latest: inPeriod.slice(0, 25),
  }
}
