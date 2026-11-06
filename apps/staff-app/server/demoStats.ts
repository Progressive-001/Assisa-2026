// "Try the demo": how many people use it, how far their demos get (hello → explain → check → done),
// and what their feedback says, so we can see whether Assisa solves the problem.
//
// Counts only. A demo is known by a random id made in the visitor's browser for that one demo, and a
// person by a short one-way hash of their address (as for the limits): never an address, a name, or
// anything said. Kept in the shared counters (Upstash), so restarts don't lose them; without Upstash,
// in memory. Counts from this machine (a laptop) are kept apart from the live site's.
//
// The owner reads them at /api/demo/stats (a page in the browser, JSON otherwise): on this machine,
// or with ?key=STATS_KEY on a deployment.

import type { Counters } from './counters.ts'
import { visitorKey } from './guestLimits.ts'

export const DEMO_STEPS = ['hello', 'explain', 'check', 'done'] as const
export type DemoStep = (typeof DEMO_STEPS)[number]

const DAY = 24 * 60 * 60
const KEEP_DAYS = 400 * DAY // daily counts: over a year
const ALWAYS = 10 * 365 * DAY // all-time counts

/** Where a count lives: the live site's counts, or this machine's (kept apart). */
export type Space = 'demo' | 'demo-local'

const today = (now: number) => new Date(now).toISOString().slice(0, 10)

/** Note that a demo reached a step. Each demo counts once per step; the first step ("hello", the
 *  demo started) also counts the person, once a day and once ever. False if not a valid step or id. */
export async function noteStep(counters: Counters, space: Space, demo: unknown, step: unknown, visitor: string, now = Date.now()): Promise<boolean> {
  if (typeof demo !== 'string' || !/^[a-z0-9-]{8,40}$/i.test(demo)) return false
  if (typeof step !== 'string' || !(DEMO_STEPS as readonly string[]).includes(step)) return false
  if ((await counters.add(`assisa:${space}:seen:${demo}:${step}`, 2 * DAY)) > 1) return true // counted already
  const date = today(now)
  const counts = [counters.add(`assisa:${space}:day:${date}:${step}`, KEEP_DAYS), counters.add(`assisa:${space}:all:${step}`, ALWAYS)]
  if (step === 'hello') {
    const person = visitorKey(visitor)
    counts.push(
      counters.add(`assisa:${space}:person-day:${date}:${person}`, 2 * DAY).then((n) => (n === 1 ? counters.add(`assisa:${space}:day:${date}:people`, KEEP_DAYS) : n)),
      counters.add(`assisa:${space}:person:${person}`, ALWAYS).then((n) => (n === 1 ? counters.add(`assisa:${space}:all:people`, ALWAYS) : n)),
    )
  }
  await Promise.all(counts)
  return true
}

/** Count one piece of feedback: its two answers (never what they wrote). */
export async function noteFeedback(counters: Counters, space: Space, f: { worked: string; helps?: string }, now = Date.now()) {
  const date = today(now)
  const names = ['feedback', `worked:${f.worked}`, ...(f.helps ? [`helps:${f.helps}`] : [])]
  await Promise.all(names.flatMap((name) => [counters.add(`assisa:${space}:day:${date}:${name}`, KEEP_DAYS), counters.add(`assisa:${space}:all:${name}`, ALWAYS)]))
}

const TOTALS = ['people', 'hello', 'explain', 'check', 'done', 'feedback', 'worked:yes', 'worked:partly', 'worked:no', 'helps:yes', 'helps:maybe', 'helps:no'] as const
const DAILY = ['people', 'hello', 'explain', 'check', 'done', 'feedback'] as const

export type DayCounts = { date: string; people: number; started: number; explained: number; checked: number; finished: number; feedback: number }
export type DemoStats = {
  space: Space
  allTime: Omit<DayCounts, 'date'> & { worked: { yes: number; partly: number; no: number }; helps: { yes: number; maybe: number; no: number } }
  days: DayCounts[]
}

const named = (n: Record<string, number>) => ({ people: n.people, started: n.hello, explained: n.explain, checked: n.check, finished: n.done, feedback: n.feedback })

/** All-time totals, and each of the last `days` days (newest first). */
export async function demoStats(counters: Counters, space: Space, now = Date.now(), days = 14): Promise<DemoStats> {
  const dates = Array.from({ length: days }, (_, i) => today(now - i * DAY * 1000))
  const keys = [...TOTALS.map((t) => `assisa:${space}:all:${t}`), ...dates.flatMap((d) => DAILY.map((t) => `assisa:${space}:day:${d}:${t}`))]
  const values = await counters.read(keys)
  const all = Object.fromEntries(TOTALS.map((t, i) => [t, values[i]]))
  return {
    space,
    allTime: {
      ...named(all),
      worked: { yes: all['worked:yes'], partly: all['worked:partly'], no: all['worked:no'] },
      helps: { yes: all['helps:yes'], maybe: all['helps:maybe'], no: all['helps:no'] },
    },
    days: dates.map((date, d) => {
      const at = TOTALS.length + d * DAILY.length
      return { date, ...named(Object.fromEntries(DAILY.map((t, i) => [t, values[at + i]]))) }
    }),
  }
}

const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '–')

/** The counts as a simple page for the owner. Numbers and dates only, nothing anyone typed. */
export function statsPage(s: DemoStats) {
  const a = s.allTime
  const card = (label: string, value: number, note = '') => `<div class="card"><b>${value}</b><span>${label}</span>${note ? `<small>${note}</small>` : ''}</div>`
  const row = (label: string, parts: [string, number][]) => {
    const total = parts.reduce((sum, [, n]) => sum + n, 0)
    return `<tr><th>${label}</th>${parts.map(([name, n]) => `<td><b>${n}</b> ${name} <small>${pct(n, total)}</small></td>`).join('')}</tr>`
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Assisa demo: usage</title><meta name="robots" content="noindex">
<style>
:root{color-scheme:dark;--bg:#08090a;--card:#121314;--line:#26282b;--text:#e5e5e6;--muted:#8a8f98;--lime:#e4f222}
@media (prefers-color-scheme:light){:root{color-scheme:light;--bg:#f6f7f9;--card:#fff;--line:#e3e6ea;--text:#0b0c0e;--muted:#5c636d;--lime:#5a6b00}}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,sans-serif}
main{max-width:960px;margin:0 auto;padding:32px 16px 48px}
h1{margin:0 0 4px;font-size:26px}h2{margin:32px 0 12px;font-size:17px}
p{margin:0;color:var(--muted)}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:20px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;display:grid;gap:2px}
.card b{font-size:30px;color:var(--lime);font-weight:600}.card span{font-weight:600}.card small{color:var(--muted)}
.scroll{overflow-x:auto}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden}
th,td{padding:10px 12px;text-align:left;border-top:1px solid var(--line);white-space:nowrap}
thead th{border-top:0;color:var(--muted);font-weight:500;font-size:13px}
td small{color:var(--muted)}
</style></head><body><main>
<h1>Who used the demo</h1>
<p>${s.space === 'demo-local' ? 'Counts from this computer only (the live site’s are kept apart).' : 'The live demo.'} People are counted by a one-way code of their address; nothing they said is kept.</p>
<div class="cards">
${card('People', a.people, 'different people, all time')}
${card('Demos started', a.started)}
${card('Explained their problem', a.explained, pct(a.explained, a.started) + ' of demos')}
${card('Reached the check', a.checked, pct(a.checked, a.started) + ' of demos')}
${card('Finished the form', a.finished, pct(a.finished, a.started) + ' of demos')}
${card('Gave feedback', a.feedback)}
</div>
<h2>What the feedback says (all time)</h2>
<div class="scroll"><table><tbody>
${row('Did Assisa understand them and fill the form?', [['yes', a.worked.yes], ['partly', a.worked.partly], ['no', a.worked.no]])}
${row('Would it help customers at a bank?', [['yes', a.helps.yes], ['maybe', a.helps.maybe], ['no', a.helps.no]])}
</tbody></table></div>
<p style="margin-top:8px">What people wrote arrives by email.</p>
<h2>Day by day (last ${s.days.length} days)</h2>
<div class="scroll"><table><thead><tr><th>Day</th><th>People</th><th>Started</th><th>Explained</th><th>Checked</th><th>Finished</th><th>Feedback</th></tr></thead><tbody>
${s.days.map((d) => `<tr><td>${d.date}</td><td>${d.people}</td><td>${d.started}</td><td>${d.explained}</td><td>${d.checked}</td><td>${d.finished}</td><td>${d.feedback}</td></tr>`).join('\n')}
</tbody></table></div>
</main></body></html>`
}
