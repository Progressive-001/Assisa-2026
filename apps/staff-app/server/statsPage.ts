// The owner's dashboard for "Try the demo", at /api/demo/stats in the browser: who used it, how far
// their demos got, what the feedback says, and everything people wrote. Also the feedback as a
// spreadsheet (/api/demo/feedback.csv). The counts come from demoStats.ts, the feedback from
// feedbackStore.ts.
//
// Plain HTML, drawn on the server: no scripts, nothing loaded from elsewhere. What people wrote is
// escaped before it reaches the page (and the page is served with a policy that runs no scripts).

import type { DayCounts, DemoStats, Space } from './demoStats.ts'
import { ENDED, HELPS, WHO, WORKED } from './feedback.ts'
import type { FeedbackRecord } from './feedbackStore.ts'

/** What the page shows: whose counts, how many days, which feedback; and the key, for its links. */
export type View = { space: Space; days: 14 | 30; worked?: keyof typeof WORKED; key: string; live: boolean }

export function viewOf(query: URLSearchParams, space: Space): View {
  const worked = query.get('worked')
  return {
    space,
    days: query.get('days') === '30' ? 30 : 14,
    worked: worked && Object.hasOwn(WORKED, worked) ? (worked as keyof typeof WORKED) : undefined,
    key: query.get('key') ?? '',
    live: query.get('live') === '1',
  }
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
/** Everything from people's own words goes through this before it reaches the page. */
export const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c])
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0)
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
const when = (at: number) =>
  new Date(at).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const dayLabel = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** A link to this page with some of the view changed (the key and ?live carried along). */
function linkTo(view: View, change: Partial<View>, path = '/api/demo/stats') {
  const v = { ...view, ...change }
  const q = new URLSearchParams()
  if (v.key) q.set('key', v.key)
  if (v.live) q.set('live', '1')
  if (path === '/api/demo/stats' && v.days !== 14) q.set('days', String(v.days))
  if (path === '/api/demo/stats' && v.worked) q.set('worked', v.worked)
  const s = q.toString()
  return esc(`${path}${s ? `?${s}` : ''}`)
}

/** People per day, as bars (oldest on the left). */
function dayChart(days: DayCounts[]) {
  const list = [...days].reverse()
  const top = Math.max(1, ...list.map((d) => d.people))
  const w = 640
  const h = 180
  const gap = 4
  const bw = (w - gap * (list.length - 1)) / list.length
  const bars = list
    .map((d, i) => {
      const bh = Math.max(1, Math.round((d.people / top) * (h - 44)))
      const x = +(i * (bw + gap)).toFixed(1)
      const mid = +(x + bw / 2).toFixed(1)
      const label = list.length <= 14 || i % 3 === 0 ? `<text x="${mid}" y="${h - 4}" class="ax">${esc(dayLabel(d.date))}</text>` : ''
      const value = d.people ? `<text x="${mid}" y="${h - 22 - bh}" class="val">${d.people}</text>` : ''
      const tip = `${esc(dayLabel(d.date))}: ${d.people} people, ${d.started} demos, ${d.finished} finished`
      return `<rect x="${x}" y="${h - 18 - bh}" width="${bw.toFixed(1)}" height="${bh}" rx="3" class="${d.people ? 'bar' : 'bar0'}"><title>${tip}</title></rect>${value}${label}`
    })
    .join('')
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="People per day">${bars}</svg>`
}

/** Where demos stop: how many of those started reached each step. */
function funnel(started: number, steps: [string, number][]) {
  return steps
    .map(([label, n]) => {
      const width = started ? Math.max(pct(n, started), n ? 2 : 0) : 0
      return `<div class="fn"><span class="fn-l">${label}</span><span class="fn-t"><i style="width:${width}%"></i></span><b>${n}</b><small>${started ? `${pct(n, started)}%` : '–'}</small></div>`
    })
    .join('')
}

/** One question's answers, as one bar split into its parts. */
function split(parts: [string, number, string][]) {
  const total = parts.reduce((sum, [, n]) => sum + n, 0)
  if (!total) return '<p class="muted">No answers yet.</p>'
  const bar = parts.map(([label, n, tone]) => (n ? `<i class="${tone}" style="width:${pct(n, total)}%" title="${label}: ${n}"></i>` : '')).join('')
  const key = parts.map(([label, n, tone]) => `<span><i class="${tone}"></i>${label} <b>${n}</b> <small>${pct(n, total)}%</small></span>`).join('')
  return `<div class="split">${bar}</div><div class="split-key">${key}</div>`
}

const TONE: Record<string, string> = { yes: 'good', partly: 'mid', maybe: 'mid', no: 'bad' }

function feedbackCard(r: FeedbackRecord) {
  const d = r.demo
  const facts = [ENDED[d.ended], `${d.details} details`, `${d.messages} messages`, mmss(d.seconds), d.situation ? `“${d.situation}”` : '', `on a ${d.device}`]
    .filter(Boolean)
    .map(esc)
    .join(' · ')
  const tags = [
    `<span class="tag ${TONE[r.worked]}">Worked: ${esc(WORKED[r.worked])}</span>`,
    r.helps ? `<span class="tag ${TONE[r.helps]}">Would help: ${esc(HELPS[r.helps])}</span>` : '',
    r.who ? `<span class="tag">${esc(WHO[r.who])}</span>` : '',
  ].join('')
  return `<article class="fb">
<header>${tags}<time>${esc(when(r.at))}</time></header>
${r.note ? `<p class="note">${esc(r.note)}</p>` : '<p class="note muted">Nothing written.</p>'}
<footer><span>${facts}</span>${r.email ? `<a href="mailto:${esc(r.email)}">${esc(r.email)}</a>` : ''}</footer>
</article>`
}

const STYLE = `
:root{color-scheme:dark;--bg:#08090a;--card:#121314;--line:#26282b;--text:#e5e5e6;--muted:#8a8f98;--lime:#e4f222;--good:#9be15d;--mid:#f0b45a;--bad:#ff8a7a;--track:#1d1f22}
@media (prefers-color-scheme:light){:root{color-scheme:light;--bg:#f6f7f9;--card:#fff;--line:#e3e6ea;--text:#0b0c0e;--muted:#5c636d;--lime:#5a6b00;--good:#3d8a1f;--mid:#b06d00;--bad:#c2412f;--track:#eceef1}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1040px;margin:0 auto;padding:28px 16px 56px}
a{color:var(--lime)}
h1{margin:0;font-size:26px;letter-spacing:-.01em}
h2{margin:0 0 14px;font-size:17px}
.muted,small{color:var(--muted)}
.top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 20px}
.top p{margin:4px 0 0;color:var(--muted)}
.actions{display:flex;flex-wrap:wrap;gap:8px}
.chip,.btn{display:inline-flex;align-items:center;gap:6px;padding:7px 13px;border-radius:999px;border:1px solid var(--line);color:var(--text);text-decoration:none;font-size:14px;background:var(--card)}
.chip.on{border-color:var(--lime);color:var(--lime)}
.btn{background:var(--lime);border-color:var(--lime);color:#0b0c0e;font-weight:600}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:22px 0}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;display:grid;gap:2px}
.card b{font-size:30px;line-height:1.1;color:var(--lime);font-weight:650}
.card span{font-weight:600}
.grid{display:grid;grid-template-columns:3fr 2fr;gap:12px}
.panel{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;min-width:0;margin-top:12px}
.grid .panel{margin-top:0}
svg{width:100%;height:auto;display:block}
.bar{fill:var(--lime)}
.bar0{fill:var(--track)}
.ax{font-size:10px;fill:var(--muted);text-anchor:middle}
.val{font-size:11px;fill:var(--text);text-anchor:middle;font-weight:600}
.fn{display:grid;grid-template-columns:150px 1fr 40px 44px;align-items:center;gap:10px;padding:7px 0}
.fn-l{font-size:14px}
.fn b,.fn small{text-align:right}
.fn-t{height:10px;border-radius:99px;background:var(--track);overflow:hidden}
.fn-t i{display:block;height:100%;border-radius:99px;background:var(--lime)}
.q{margin:0 0 8px;font-weight:600}
.split{display:flex;height:12px;border-radius:99px;overflow:hidden;background:var(--track);gap:2px}
.split i{display:block;height:100%}
.good{background:var(--good)}
.mid{background:var(--mid)}
.bad{background:var(--bad)}
.split-key{display:flex;flex-wrap:wrap;gap:6px 16px;margin:8px 0 18px;font-size:14px}
.split-key span{display:inline-flex;align-items:center;gap:6px}
.split-key i{width:9px;height:9px;border-radius:50%;display:inline-block}
.filters{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:6px}
.fb{border-top:1px solid var(--line);padding:14px 0}
.fb header{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.fb time{margin-left:auto;font-size:13px;color:var(--muted)}
.tag{font-size:12.5px;padding:3px 9px;border-radius:999px;border:1px solid var(--line);background:none}
.tag.good{color:var(--good);border-color:currentColor;background:none}
.tag.mid{color:var(--mid);border-color:currentColor;background:none}
.tag.bad{color:var(--bad);border-color:currentColor;background:none}
.note{margin:8px 0;white-space:pre-wrap;overflow-wrap:anywhere}
.fb footer{display:flex;flex-wrap:wrap;gap:6px 16px;justify-content:space-between;font-size:13px;color:var(--muted)}
.fb footer a{overflow-wrap:anywhere}
.foot{margin-top:18px;font-size:13px;color:var(--muted)}
@media (max-width:760px){.grid{grid-template-columns:1fr}.fn{grid-template-columns:110px 1fr 32px 40px}}
`

/** The owner's page: who used the demo, how far they got, and what their feedback says. */
export function statsPage(s: DemoStats, feedback: FeedbackRecord[], view: View) {
  const a = s.allTime
  const sum = (k: keyof Omit<DayCounts, 'date'>) => s.days.reduce((n, d) => n + d[k], 0)
  const period = { people: sum('people'), started: sum('started'), explained: sum('explained'), checked: sum('checked'), finished: sum('finished') }
  const answered = a.worked.yes + a.worked.partly + a.worked.no
  const shown = view.worked ? feedback.filter((r) => r.worked === view.worked) : feedback
  const count = (w: keyof typeof WORKED) => feedback.filter((r) => r.worked === w).length
  const card = (label: string, value: string | number, note = '') => `<div class="card"><b>${value}</b><span>${label}</span>${note ? `<small>${note}</small>` : ''}</div>`
  const filter = (label: string, worked: View['worked'], n: number) =>
    `<a class="chip${view.worked === worked ? ' on' : ''}" href="${linkTo(view, { worked })}">${label} <small>${n}</small></a>`
  const period14 = `<a class="chip${view.days === 14 ? ' on' : ''}" href="${linkTo(view, { days: 14 })}">Last 14 days</a>`
  const period30 = `<a class="chip${view.days === 30 ? ' on' : ''}" href="${linkTo(view, { days: 30 })}">Last 30 days</a>`
  const csv = `<a class="btn" href="${linkTo(view, {}, '/api/demo/feedback.csv')}">Download feedback (CSV)</a>`

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Assisa demo dashboard</title><meta name="robots" content="noindex"><style>${STYLE}</style></head><body><main>
<div class="top">
<div><h1>Assisa demo dashboard</h1><p>${s.space === 'demo-local' ? 'Tries from this computer only (the live site’s are kept apart).' : 'The live demo.'}</p></div>
<div class="actions">${period14}${period30}${csv}</div>
</div>

<div class="cards">
${card('People', a.people, 'different people, all time')}
${card('Demos started', a.started, 'all time')}
${card('Finished the form', `${pct(a.finished, a.started)}%`, `${a.finished} of ${a.started} demos`)}
${card('Gave feedback', a.feedback, `${pct(a.feedback, a.started)}% of demos`)}
${card('Said Assisa worked', answered ? `${pct(a.worked.yes, answered)}%` : '–', answered ? `${a.worked.yes} yes, ${a.worked.partly} partly, ${a.worked.no} no` : 'no answers yet')}
</div>

<div class="grid">
<section class="panel"><h2>People per day <small>· last ${view.days} days · ${period.people} people, ${period.started} demos</small></h2>${dayChart(s.days)}</section>
<section class="panel"><h2>Where demos stop <small>· last ${view.days} days</small></h2>${funnel(period.started, [
    ['Started', period.started],
    ['Explained the problem', period.explained],
    ['Reached the check', period.checked],
    ['Finished the form', period.finished],
  ])}</section>
</div>

<section class="panel"><h2>What the feedback says <small>· all time</small></h2>
<p class="q">Did Assisa understand them and fill in the form?</p>${split([['Yes', a.worked.yes, 'good'], ['Partly', a.worked.partly, 'mid'], ['No', a.worked.no, 'bad']])}
<p class="q">Would it help customers at a bank?</p>${split([['Yes', a.helps.yes, 'good'], ['Maybe', a.helps.maybe, 'mid'], ['No', a.helps.no, 'bad']])}
</section>

<section class="panel"><h2>What people wrote <small>· newest first</small></h2>
<div class="filters">${filter('All', undefined, feedback.length)}${filter('Worked: yes', 'yes', count('yes'))}${filter('Partly', 'partly', count('partly'))}${filter('No', 'no', count('no'))}</div>
${shown.length ? shown.map(feedbackCard).join('\n') : '<p class="muted">No feedback here yet.</p>'}
</section>

<p class="foot">Feedback is kept for 12 months, then removed. Only what people answered in the feedback questions is kept, never what they said in the demo. People are counted by a one-way code of their address.</p>
</main></body></html>`
}

/** The feedback as a spreadsheet (CSV), newest first. Opens in Excel or Google Sheets. */
export function feedbackCsv(rows: FeedbackRecord[]) {
  // Quoted; and a cell that starts like a formula is kept as text, so a spreadsheet never runs it.
  const cell = (v: unknown) => {
    let t = String(v ?? '')
    if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`
    return `"${t.replace(/"/g, '""')}"`
  }
  const head = ['Date (Lagos)', 'Worked', 'Would help', 'Who', 'What they wrote', 'Email', 'How the demo ended', 'Details filled', 'Messages', 'Time', 'Situation', 'Device']
  const lines = rows.map((r) =>
    [when(r.at), WORKED[r.worked], r.helps ? HELPS[r.helps] : '', r.who ? WHO[r.who] : '', r.note, r.email, ENDED[r.demo.ended], r.demo.details, r.demo.messages, mmss(r.demo.seconds), r.demo.situation, r.demo.device]
      .map(cell)
      .join(','),
  )
  // The mark at the start tells Excel the file is UTF-8 (₦, ’ and names show correctly).
  return '﻿' + [head.map(cell).join(','), ...lines].join('\r\n') + '\r\n'
}
