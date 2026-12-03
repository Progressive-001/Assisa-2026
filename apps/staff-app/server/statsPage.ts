// The owner's dashboard for "Try the demo", at /api/demo/stats in the browser: who used it, how far
// their demos got, what the feedback says, and an inbox of everything people wrote. Also the feedback
// as a spreadsheet (/api/demo/feedback.csv). Counts come from demoStats.ts, feedback from
// feedbackStore.ts.
//
// What one demo conversation costs is its own section (costPage.ts, from costs.ts).
//
// Drawn on the server. What people wrote is escaped before it reaches the page, and the page runs
// one small script of our own (hover details, put in with textContent), allowed by a nonce: nothing
// else can run, and nothing is loaded from elsewhere.

import type { DayCounts, DemoStats, Space } from './demoStats.ts'
import { ENDED, HELPS, WHO, WORKED } from './feedback.ts'
import type { FeedbackRecord } from './feedbackStore.ts'
import type { CostReport } from './costs.ts'
import { COST_SKELETON, COST_STYLE, costSection } from './costPage.ts'
import type { FormUsageReport } from './formUsage.ts'
import { FORMS_SKELETON, FORMS_STYLE, formsSection } from './formUsagePage.ts'
import { URL_KEY_WARNING } from './statsKey.ts'

export const PERIODS = [7, 14, 30, 90] as const
export type Period = (typeof PERIODS)[number]

/** What the page shows. The key (for its links) and whether it may switch to the live site's counts. */
export type View = {
  space: Space
  days: Period
  worked?: keyof typeof WORKED
  only?: 'comments' | 'email'
  all: boolean
  key: string
  live: boolean
  /** Opened on this machine: it can switch between this machine's tries and the live site's. */
  local: boolean
}

export function viewOf(query: URLSearchParams, space: Space, local = false): View {
  const days = Number(query.get('days'))
  const worked = query.get('worked')
  const only = query.get('only')
  return {
    space,
    days: (PERIODS as readonly number[]).includes(days) ? (days as Period) : 14,
    worked: worked && Object.hasOwn(WORKED, worked) ? (worked as keyof typeof WORKED) : undefined,
    only: only === 'comments' || only === 'email' ? only : undefined,
    all: query.get('all') === '1',
    key: query.get('key') ?? '',
    live: query.get('live') === '1',
    local,
  }
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
/** Everything from people's own words goes through this before it reaches the page. */
export const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c])
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0)
const num = (n: number) => n.toLocaleString('en-GB')
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
const LAGOS = { timeZone: 'Africa/Lagos' } as const
const when = (at: number) => new Date(at).toLocaleString('en-GB', { ...LAGOS, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const dayLabel = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
/** Midnight in Lagos (UTC+1) at the start of a day. */
const startOf = (date: string) => Date.parse(`${date}T00:00:00+01:00`)

/** When a period of `days` days (today included, Lagos time) began. */
export const periodStart = (days: number, now = Date.now()) => startOf(new Date(now + 60 * 60 * 1000 - (days - 1) * 86_400_000).toISOString().slice(0, 10))

function ago(at: number, now: number) {
  const m = Math.max(0, Math.round((now - at) / 60000))
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  return d < 30 ? `${d} day${d === 1 ? '' : 's'} ago` : when(at).split(',')[0]
}

/** A link to this page with some of the view changed (the key and ?live carried along). */
function linkTo(view: View, change: Partial<View>, path = '/api/demo/stats', hash = '') {
  const v = { ...view, ...change }
  const q = new URLSearchParams()
  if (v.key) q.set('key', v.key)
  if (v.live) q.set('live', '1')
  if (path === '/api/demo/stats') {
    if (v.days !== 14) q.set('days', String(v.days))
    if (v.worked) q.set('worked', v.worked)
    if (v.only) q.set('only', v.only)
    if (v.all) q.set('all', '1')
  } else q.set('days', String(v.days))
  const s = q.toString()
  return esc(`${path}${s ? `?${s}` : ''}${hash}`)
}

/** Hover and focus details: "value|what it is", shown by the page's script. */
const tip = (value: string, label: string) => `data-tip="${esc(`${value}|${label}`)}" tabindex="0"`

// ── Pieces ────────────────────────────────────────────────────────────

type Sums = Omit<DayCounts, 'date'>
const sumOf = (days: DayCounts[]): Sums => {
  const keys = ['people', 'started', 'explained', 'checked', 'finished', 'feedback'] as const
  return Object.fromEntries(keys.map((k) => [k, days.reduce((n, d) => n + d[k], 0)])) as Sums
}

/** The change against the previous period, coloured by whether it is better (up is better here). */
function delta(cur: number, prev: number, unit: 'count' | 'pts', days: number) {
  const diff = Math.round(cur - prev)
  const vs = `vs previous ${days} days`
  if (!diff) return `<span class="delta flat" title="${vs}">No change</span>`
  const text = `${diff > 0 ? '+' : '−'}${num(Math.abs(diff))}${unit === 'pts' ? ' pts' : ''}`
  return `<span class="delta ${diff > 0 ? 'up' : 'down'}" title="${vs}"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="${diff > 0 ? 'M5 2 9 8H1z' : 'M5 8 1 2h8z'}"/></svg>${text}<small> ${vs}</small></span>`
}

/** A small trend line: the period's days, oldest to newest, the last one marked. */
function sparkline(values: number[]) {
  if (values.length < 2) return ''
  const w = 120
  const h = 30
  const top = Math.max(1, ...values)
  const pts = values.map((v, i) => [+((i / (values.length - 1)) * (w - 6) + 3).toFixed(1), +(h - 4 - (v / top) * (h - 8)).toFixed(1)])
  const line = pts.map((p) => p.join(',')).join(' ')
  const [lx, ly] = pts[pts.length - 1]
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${line}"/><circle cx="${lx}" cy="${ly}" r="3.5"/></svg>`
}

function tile(label: string, value: string, sub: string, deltaHtml: string, trend: number[]) {
  return `<div class="tile"><span class="tile-l">${label}</span><b class="tile-v">${value}</b><div class="tile-row">${deltaHtml}${sparkline(trend)}</div><small class="tile-s">${sub}</small></div>`
}

/** People per day, as columns (oldest on the left). Hover or focus a column for its day. */
function dayChart(days: DayCounts[]) {
  const list = [...days].reverse()
  const top = Math.max(1, ...list.map((d) => d.people))
  const step = top <= 4 ? 1 : Math.ceil(top / 4)
  const max = Math.ceil(top / step) * step
  const w = 680
  const plot = 250
  const left = 28
  const h = plot + 26
  const slot = (w - left) / list.length
  const bw = Math.min(24, slot - 4)
  const y = (v: number) => +(plot - (v / max) * (plot - 12)).toFixed(1)
  const grid = Array.from({ length: max / step + 1 }, (_, i) => i * step)
    .map((v) => `<line x1="${left}" x2="${w}" y1="${y(v)}" y2="${y(v)}" class="${v ? 'grid' : 'base'}"/><text x="${left - 8}" y="${y(v) + 4}" class="ytick">${v}</text>`)
    .join('')
  const every = list.length <= 14 ? 1 : list.length <= 30 ? 3 : 10
  const cols = list
    .map((d, i) => {
      const cx = left + slot * i + slot / 2
      const x = +(cx - bw / 2).toFixed(1)
      const bh = d.people ? Math.max(3, plot - y(d.people)) : 0
      const r = Math.min(4, bw / 2, bh)
      const yTop = plot - bh
      // Rounded at the data end, square at the baseline.
      const bar = bh
        ? `<path class="col" d="M${x},${plot} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${x + bw - r} Q${x + bw},${yTop} ${x + bw},${yTop + r} V${plot} Z"/>`
        : ''
      // Counted back from the newest day, so the labels never crowd at the end.
      const label = (list.length - 1 - i) % every === 0 ? `<text x="${cx}" y="${h - 6}" class="xtick${((list.length - 1 - i) / every) % 2 ? ' alt' : ''}">${esc(dayLabel(d.date))}</text>` : ''
      const value = d.people && (list.length <= 14 || d.people === top) ? `<text x="${cx}" y="${yTop - 6}" class="cap">${d.people}</text>` : ''
      const hit = `<rect class="hit" x="${(cx - slot / 2).toFixed(1)}" y="0" width="${slot.toFixed(1)}" height="${plot}" ${tip(`${d.people} ${d.people === 1 ? 'person' : 'people'}`, `${dayLabel(d.date)} · ${d.started} demos · ${d.finished} finished`)}/>`
      return `${bar}${value}${label}${hit}`
    })
    .join('')
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="People per day">${grid}${cols}</svg>`
}

/** The journey: of the demos started, how many reached each step, and where they left. */
function journey(s: Sums) {
  const steps: [string, string, number][] = [
    ['Started a demo', 'Chose a situation and began', s.started],
    ['Explained the problem', 'Told Assisa what happened', s.explained],
    ['Reached the check', 'Assisa read the form back', s.checked],
    ['Finished the form', 'Confirmed it was right', s.finished],
  ]
  return steps
    .map(([label, hint, n], i) => {
      const width = s.started ? Math.max(pct(n, s.started), n ? 3 : 0) : 0
      const prev = i ? steps[i - 1][2] : 0
      const gone = i ? Math.max(0, prev - n) : 0
      const link = i
        ? `<div class="jr-link"><span>${prev ? `${pct(n, prev)}% continued` : '–'}</span>${gone ? `<span class="jr-drop">${num(gone)} left here</span>` : ''}</div>`
        : ''
      return `${link}<div class="jr" ${tip(`${num(n)} demos`, `${label} · ${s.started ? pct(n, s.started) : 0}% of those started`)}>
<div class="jr-n">${i + 1}</div>
<div class="jr-main"><div class="jr-top"><span><b>${label}</b><small>${hint}</small></span><span class="jr-val"><b>${num(n)}</b><small>${s.started ? `${pct(n, s.started)}%` : '–'}</small></span></div>
<div class="jr-track"><i style="width:${width}%"></i></div></div></div>`
    })
    .join('')
}

/** One question's answers: the share who said yes, then one bar split Yes · middle · No. */
function sentiment(rows: { q: string; n: number; no: number; mid: number; yes: number; midLabel: string }[]) {
  return rows
    .map((r) => {
      if (!r.n) return `<div class="sv"><p class="sv-q">${r.q}</p><p class="sv-empty">No answers in this period yet.</p></div>`
      const parts: [string, string, number][] = [
        ['pos', 'Yes', r.yes],
        ['neu', r.midLabel, r.mid],
        ['neg', 'No', r.no],
      ]
      const net = pct(r.yes, r.n) - pct(r.no, r.n)
      const bar = parts
        .filter(([, , n]) => n)
        .map(([tone, label, n]) => {
          const share = (n / r.n) * 100
          return `<i class="${tone}" style="flex:${n} 1 0" ${tip(`${n} · ${Math.round(share)}%`, `${label} (${r.n} answers)`)}>${share >= 12 ? `<em>${Math.round(share)}%</em>` : ''}</i>`
        })
        .join('')
      const legend = parts.map(([tone, label, n]) => `<span><i class="${tone}"></i>${label} <b>${n}</b></span>`).join('')
      return `<div class="sv">
<div class="sv-head"><p class="sv-q">${r.q}</p><span class="sv-n">${r.n} answer${r.n === 1 ? '' : 's'}</span></div>
<p class="sv-big"><b>${pct(r.yes, r.n)}%</b> said yes<span class="sv-net" title="Yes minus No, as a share of the answers: above 0, more said yes than no">Net ${net > 0 ? '+' : net < 0 ? '−' : ''}${Math.abs(net)}</span></p>
<div class="sbar" role="img" aria-label="${esc(`${r.q} Yes ${r.yes}, ${r.midLabel} ${r.mid}, No ${r.no}`)}">${bar}</div>
<p class="sv-foot">${legend}</p></div>`
    })
    .join('')
}

/** A breakdown, largest first, as thin bars of each one's share. Past five, the rest is "Other". */
function ranked(title: string, entries: [string, number][]) {
  const sorted = entries.filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
  const rows = sorted.length > 5 ? [...sorted.slice(0, 4), ['Other', sorted.slice(4).reduce((n, [, v]) => n + v, 0)] as [string, number]] : sorted
  const total = rows.reduce((n, [, v]) => n + v, 0)
    const list = rows.length
    ? rows
        .map(
          ([label, n]) =>
            `<li ${tip(`${n} · ${pct(n, total)}%`, label)}><span class="rk-l">${esc(label)}</span><b>${n}<small> · ${pct(n, total)}%</small></b><span class="rk-t"><i style="width:${Math.max(2, (n / total) * 100).toFixed(1)}%"></i></span></li>`,
        )
        .join('')
    : '<li class="muted">Nothing yet.</li>'
  return `<div class="rk"><p class="rk-h">${title}</p><ul>${list}</ul></div>`
}

const VERDICT: Record<string, { tone: string; icon: string }> = {
  yes: { tone: 'pos', icon: '<path d="M3.5 8.5 6.5 11.5 12.5 4.5"/>' },
  partly: { tone: 'neu', icon: '<path d="M4 8h8"/>' },
  maybe: { tone: 'neu', icon: '<path d="M4 8h8"/>' },
  no: { tone: 'neg', icon: '<path d="m4.5 4.5 7 7m0-7-7 7"/>' },
}
const pill = (answer: string, text: string) => {
  const v = VERDICT[answer]
  return `<span class="pill ${v.tone}"><svg viewBox="0 0 16 16" aria-hidden="true">${v.icon}</svg>${esc(text)}</span>`
}

function inboxRow(r: FeedbackRecord, now: number) {
  const d = r.demo
  const who = r.email || 'Anonymous'
  const initial = r.email ? r.email[0].toUpperCase() : '?'
  const facts = [ENDED[d.ended], `${d.details} details`, `${d.messages} messages`, mmss(d.seconds), d.device === 'phone' ? 'Phone' : 'Computer'].map(esc).join(' · ')
  const reply = r.email
    ? `<a class="reply" href="mailto:${esc(r.email)}?subject=${encodeURIComponent('Your feedback on the Assisa demo')}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 4 2.5 8l4 4M3 8h6.5A4 4 0 0 1 13.5 12v.5"/></svg>Reply</a>`
    : ''
  return `<article class="row">
<div class="who"><span class="avatar${r.email ? '' : ' anon'}" aria-hidden="true">${esc(initial)}</span><div><b>${esc(who)}</b><small>${r.who ? esc(WHO[r.who]) : 'Didn’t say who they are'}</small></div></div>
<div class="verdict">${pill(r.worked, `Worked: ${WORKED[r.worked]}`)}${r.helps ? pill(r.helps, `Would help: ${HELPS[r.helps]}`) : ''}</div>
<div class="msg">${r.note ? `<p>${esc(r.note)}</p>` : '<p class="muted">No comment written.</p>'}<small>${d.situation ? `<span class="sit">${esc(d.situation)}</span>` : ''}${facts}</small></div>
<div class="meta"><time title="${esc(when(r.at))} (Lagos)">${esc(ago(r.at, now))}</time>${reply}</div>
</article>`
}

const NAV_ICON = {
  overview: '<path d="M2.5 13.5h11M4.5 11V7.5M8 11V4.5M11.5 11V9"/>',
  journey: '<path d="M2.5 4.5h11M4 8h8M5.5 11.5h5"/>',
  feedback: '<path d="M8 13.5c3 0 5.5-2.2 5.5-5S11 3.5 8 3.5 2.5 5.7 2.5 8.5c0 1.1.4 2.1 1 3l-.5 2 2-.6c.9.4 1.9.6 3 .6Z"/>',
  costs: '<circle cx="8" cy="8" r="5.5"/><path d="M9.8 6.2c-.3-.6-1-1-1.8-1-1 0-1.8.6-1.8 1.4 0 1.9 3.6 1 3.6 2.9 0 .8-.8 1.4-1.8 1.4-.8 0-1.5-.4-1.8-1M8 4v1.2M8 10.9V12"/>',
  forms: '<path d="M4 2.5h5.5L12 5v8.5H4zM9.5 2.5V5H12M6 8h4M6 10.5h4"/>',
  inbox: '<path d="M2.5 9.5 4.5 3.5h7l2 6v3h-11zM2.5 9.5h3.5l.8 1.5h2.4l.8-1.5h3.5"/>',
}
const navIcon = (k: keyof typeof NAV_ICON) => `<svg viewBox="0 0 16 16" aria-hidden="true">${NAV_ICON[k]}</svg>`

// ── The page ──────────────────────────────────────────────────────────
//
// It opens at once as its frame (sidebar, header, period control) with a skeleton of each section,
// shaped like the section it stands for. The page then asks for the numbers (?parts=1) and the
// sections replace their skeletons one after another: the key numbers, the charts, the feedback,
// then the inbox. Without scripts, a link opens the whole page drawn on the server (?static=1).

/** The four sections, in the order they appear, and the small texts in the frame. */
export type Parts = {
  slots: { inboxCount: string; allTime: string; updated: string }
  parts: { tiles: string; charts: string; feedback: string; costs: string; forms: string; inbox: string }
}
const ORDER = ['tiles', 'charts', 'feedback', 'costs', 'forms', 'inbox'] as const

/** The sections, drawn from the counts. `stats` holds twice the period (this one, then the one
 *  before, newest first), for the changes. `costs`: what a demo conversation costs (costs.ts). */
export function dashboardParts(stats: DemoStats, feedback: FeedbackRecord[], view: View, now = Date.now(), costs?: CostReport, forms?: FormUsageReport): Parts {
  const D = view.days
  const cur = stats.days.slice(0, D)
  const prev = stats.days.slice(D, D * 2)
  const c = sumOf(cur)
  const p = sumOf(prev)
  const from = cur.length ? startOf(cur[cur.length - 1].date) : 0
  const prevFrom = prev.length ? startOf(prev[prev.length - 1].date) : from
  const fb = feedback.filter((r) => r.at >= from)
  const fbPrev = feedback.filter((r) => r.at >= prevFrom && r.at < from)
  const trend = (k: keyof Sums) => [...cur].reverse().map((d) => d[k])
  const rateTrend = (k: keyof Sums) => [...cur].reverse().map((d) => (d.started ? (d[k] / d.started) * 100 : 0))
  const score = (list: FeedbackRecord[]) => (list.length ? pct(list.filter((r) => r.worked === 'yes').length, list.length) : 0)

  // The inbox: this period, filtered.
  const count = (w: string) => fb.filter((r) => r.worked === w).length
  const filtered = fb.filter((r) => (!view.worked || r.worked === view.worked) && (view.only !== 'comments' || r.note) && (view.only !== 'email' || r.email))
  const shown = view.all ? filtered : filtered.slice(0, 50)
  const chip = (label: string, change: Partial<View>, on: boolean, n?: number) =>
    `<a class="chip${on ? ' on' : ''}" href="${linkTo(view, { ...change, all: false }, '/api/demo/stats', '#inbox')}">${label}${n === undefined ? '' : ` <small>${n}</small>`}</a>`

  const tally = <K extends string>(get: (r: FeedbackRecord) => K | undefined, names: Record<K, string>) =>
    Object.entries(
      fb.reduce<Record<string, number>>((acc, r) => {
        const k = get(r)
        if (k) acc[names[k]] = (acc[names[k]] ?? 0) + 1
        return acc
      }, {}),
    ) as [string, number][]
  const a = stats.allTime

  const tiles = `<section class="tiles" aria-label="Key numbers">
${tile('People', num(c.people), 'Visitors each day, added up', delta(c.people, p.people, 'count', D), trend('people'))}
${tile('Demos started', num(c.started), `${num(c.explained)} explained their problem`, delta(c.started, p.started, 'count', D), trend('started'))}
${tile('Finished the form', `${pct(c.finished, c.started)}%`, `${num(c.finished)} of ${num(c.started)} demos`, delta(pct(c.finished, c.started), pct(p.finished, p.started), 'pts', D), rateTrend('finished'))}
${tile('Gave feedback', num(c.feedback), `${pct(c.feedback, c.started)}% of demos`, delta(c.feedback, p.feedback, 'count', D), trend('feedback'))}
${tile('Said Assisa worked', fb.length ? `${score(fb)}%` : '–', fb.length ? `${count('yes')} of ${fb.length} answers` : 'No answers yet', fb.length || fbPrev.length ? delta(score(fb), score(fbPrev), 'pts', D) : '<span class="delta flat">–</span>', [])}
</section>`

  const charts = `<div class="duo">
<section class="card">
<div class="card-h"><h2>People per day</h2><small>${num(c.people)} people · ${num(c.started)} demos</small></div>
${dayChart(cur)}
<details class="as-table"><summary>Show as a table</summary><table><thead><tr><th>Day</th><th>People</th><th>Started</th><th>Explained</th><th>Checked</th><th>Finished</th><th>Feedback</th></tr></thead><tbody>
${cur.map((d) => `<tr><td>${esc(dayLabel(d.date))}</td><td>${d.people}</td><td>${d.started}</td><td>${d.explained}</td><td>${d.checked}</td><td>${d.finished}</td><td>${d.feedback}</td></tr>`).join('')}
</tbody></table></details>
</section>
<section class="card" id="journey">
<div class="card-h"><h2>The journey</h2><small>Where demos stop</small></div>
${journey(c)}
</section>
</div>`

  const feedbackSection = `<section class="card" id="feedback">
<div class="card-h"><h2>What the feedback says</h2><small>${fb.length} answer${fb.length === 1 ? '' : 's'} in the last ${D} days</small></div>
<div class="feedback-grid">
<div class="sentiment">${sentiment([
    { q: 'Did Assisa understand them and fill in the form?', n: fb.length, no: count('no'), mid: count('partly'), yes: count('yes'), midLabel: 'Partly' },
    {
      q: 'Would it help customers at a bank?',
      n: fb.filter((r) => r.helps).length,
      no: fb.filter((r) => r.helps === 'no').length,
      mid: fb.filter((r) => r.helps === 'maybe').length,
      yes: fb.filter((r) => r.helps === 'yes').length,
      midLabel: 'Maybe',
    },
  ])}</div>
<div class="breakdowns">
${ranked('Who they are', tally((r) => r.who, WHO))}
${ranked('Situation they played', tally((r) => r.demo.situation || undefined, Object.fromEntries(fb.map((r) => [r.demo.situation, r.demo.situation]))))}
${ranked('How their demo ended', tally((r) => r.demo.ended, ENDED))}
${ranked('Device', tally((r) => r.demo.device, { phone: 'Phone', computer: 'Computer' }))}
</div>
</div>
</section>`

  const inbox = `<section class="card inbox" id="inbox">
<div class="card-h"><h2>Inbox</h2><small>Everything people wrote, newest first</small></div>
<div class="chips">
${chip('All', { worked: undefined }, !view.worked, fb.length)}${chip('Worked', { worked: 'yes' }, view.worked === 'yes', count('yes'))}${chip('Partly', { worked: 'partly' }, view.worked === 'partly', count('partly'))}${chip('Didn’t work', { worked: 'no' }, view.worked === 'no', count('no'))}
<span class="chips-gap"></span>
${chip('With a comment', { only: view.only === 'comments' ? undefined : 'comments' }, view.only === 'comments')}${chip('Can reply', { only: view.only === 'email' ? undefined : 'email' }, view.only === 'email')}
</div>
${shown.length ? `<div class="rows">${shown.map((r) => inboxRow(r, now)).join('\n')}</div>` : '<p class="empty">No feedback here yet. When people finish the demo and answer the questions, it shows up here.</p>'}
${filtered.length > shown.length ? `<a class="more" href="${linkTo(view, { all: true }, '/api/demo/stats', '#inbox')}">Show all ${filtered.length}</a>` : ''}
</section>`

  return {
    slots: {
      inboxCount: num(fb.length),
      allTime: `All time: ${num(a.people)} people · ${num(a.started)} demos · ${num(a.feedback)} feedback`,
      updated: `Last ${D} days · updated ${new Date(now).toLocaleTimeString('en-GB', { ...LAGOS, hour: '2-digit', minute: '2-digit' })} (Lagos)`,
    },
    parts: { tiles, charts, feedback: feedbackSection, costs: costSection(costs), forms: formsSection(forms), inbox },
  }
}

// ── The skeletons: each the shape of the section it stands for ─────────

const sk = (cls: string, style = '') => `<i class="sk ${cls}"${style ? ` style="${style}"` : ''}></i>`
const SKELETON: Record<(typeof ORDER)[number], string> = {
  tiles: `<section class="tiles">${Array.from({ length: 5 }, () => `<div class="tile">${sk('sk-t', 'width:45%')}${sk('sk-v')}<div class="tile-row">${sk('sk-t', 'width:30%')}${sk('sk-spark')}</div>${sk('sk-t', 'width:70%')}</div>`).join('')}</section>`,
  charts: `<div class="duo"><section class="card"><div class="card-h">${sk('sk-h')}${sk('sk-t', 'width:22%')}</div><div class="sk-cols">${[46, 38, 24, 46, 30, 56, 34, 56, 50, 50, 40, 66, 56, 66].map((h) => sk('sk-col', `height:${h * 1.6}%`)).join('')}</div>${sk('sk-t', 'width:18%;margin-top:14px')}</section>
<section class="card"><div class="card-h">${sk('sk-h')}${sk('sk-t', 'width:28%')}</div>${[100, 84, 59, 48].map((w) => `<div class="sk-jr">${sk('sk-dot')}<div>${sk('sk-t', 'width:42%')}${sk('sk-t', 'width:30%;margin-top:6px')}${sk('sk-track', `width:${w}%`)}</div></div>`).join('')}</section></div>`,
  feedback: `<section class="card"><div class="card-h">${sk('sk-h')}${sk('sk-t', 'width:16%')}</div><div class="feedback-grid"><div class="sentiment">${Array.from({ length: 2 }, () => `<div class="sv">${sk('sk-t', 'width:60%')}${sk('sk-v', 'margin:14px 0')}${sk('sk-bar')}${sk('sk-t', 'width:45%;margin-top:14px')}</div>`).join('')}</div>
<div class="breakdowns">${Array.from({ length: 4 }, () => `<div class="rk">${sk('sk-t', 'width:50%')}${[80, 55, 35].map((w) => `${sk('sk-t', 'width:70%;margin-top:14px')}${sk('sk-track', `width:${w}%`)}`).join('')}</div>`).join('')}</div></div></section>`,
  costs: COST_SKELETON,
  forms: FORMS_SKELETON,
  inbox: `<section class="card"><div class="card-h">${sk('sk-h')}${sk('sk-t', 'width:24%')}</div><div class="chips">${[52, 74, 64, 92].map((w) => sk('sk-chip', `width:${w}px`)).join('')}</div><div class="rows">${Array.from({ length: 4 }, () => `<div class="row"><div class="who">${sk('sk-avatar')}<div style="flex:1">${sk('sk-t', 'width:70%')}${sk('sk-t', 'width:50%;margin-top:6px')}</div></div><div>${sk('sk-chip', 'width:110px')}${sk('sk-chip', 'width:130px;margin-top:6px')}</div><div>${sk('sk-t', 'width:85%')}${sk('sk-t', 'width:60%;margin-top:8px')}</div><div>${sk('sk-t', 'width:60%;margin-left:auto')}</div></div>`).join('')}</div></section>`,
}

/** The page's frame, with each section either drawn (`content`) or as its skeleton (to be loaded). */
function frame(view: View, nonce: string, content?: Parts) {
  const periods = PERIODS.map((d) => `<a class="seg${d === view.days ? ' on' : ''}" href="${linkTo(view, { days: d, all: false })}"${d === view.days ? ' aria-current="true"' : ''}>${d} days</a>`).join('')
  const source = view.local
    ? `<div class="source"><p>Showing</p><div class="segs"><a class="seg${view.space === 'demo-local' ? ' on' : ''}" href="${linkTo({ ...view, live: false }, {})}">This computer</a><a class="seg${view.space === 'demo' ? ' on' : ''}" href="${linkTo({ ...view, live: true }, {})}">Live site</a></div></div>`
    : '<div class="source"><p>Showing</p><span class="live-dot">Live demo</span></div>'
  const slot = (name: keyof Parts['slots'], cls: string, tag = 'span') =>
    content ? `<${tag} class="${cls}">${esc(content.slots[name])}</${tag}>` : `<${tag} class="${cls}" data-slot="${name}">${name === 'inboxCount' ? '·' : ''}</${tag}>`
  const part = (name: (typeof ORDER)[number]) =>
    content ? `<div class="part">${content.parts[name]}</div>` : `<div class="part is-loading" data-part="${name}" aria-busy="true">${SKELETON[name]}</div>`
  const staticLink = `${linkTo(view, {})}${view.key || view.live || view.days !== 14 || view.worked || view.only || view.all ? '&amp;' : '?'}static=1`

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Demo insights · Assisa</title><meta name="robots" content="noindex"><link rel="icon" type="image/svg+xml" href="${FAVICON}"><style>${STYLE}${COST_STYLE}${FORMS_STYLE}</style></head><body>
<div class="app">
<aside class="side">
<div class="brand"><span class="mark">A</span><div><b>Assisa</b><small>Demo insights</small></div></div>
<nav aria-label="Sections">
<a href="#overview">${navIcon('overview')}Overview</a>
<a href="#journey">${navIcon('journey')}Journey</a>
<a href="#feedback">${navIcon('feedback')}Feedback</a>
<a href="#costs">${navIcon('costs')}Cost</a>
<a href="#forms">${navIcon('forms')}Forms</a>
<a href="#inbox">${navIcon('inbox')}Inbox ${slot('inboxCount', 'count')}</a>
</nav>
${source}
${slot('allTime', 'side-note', 'p')}
</aside>

<main>
<header class="head" id="overview">
<div><h1>Demo insights</h1><p>Who tried the Assisa demo, how far they got, and what they told us.</p></div>
<div class="filters"><div class="segs" role="group" aria-label="Period">${periods}</div><a class="btn" href="${linkTo(view, {}, '/api/demo/feedback.csv')}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5v8m-3.5-3.5L8 10.5 11.5 7M3 13.5h10"/></svg>Export CSV</a></div>
</header>
${content ? `<p class="updated">${esc(content.slots.updated)}</p>` : `<p class="updated" data-slot="updated">Loading the last ${view.days} days…</p>`}
${content ? '' : `<p class="sr-only" role="status" data-status>Loading the dashboard.</p><noscript><p class="load-error">This page loads its numbers with a script. <a href="${staticLink}">Open it without scripts</a>.</p></noscript>`}
${ORDER.map(part).join('\n')}

<p class="foot">Feedback is kept for 12 months, then removed. Only what people answered in the feedback questions is kept, never what they said in the demo. People are counted by a one-way code of their address.</p>
</main>
</div>
<script nonce="${nonce}">${SCRIPT}${content ? '' : LOADER}</script>
</body></html>`
}

/** The whole page, drawn on the server (for ?static=1, and for tests). */
export function statsPage(stats: DemoStats, feedback: FeedbackRecord[], view: View, nonce: string, now = Date.now(), costs?: CostReport, forms?: FormUsageReport) {
  return frame(view, nonce, dashboardParts(stats, feedback, view, now, costs, forms))
}

/** The page as it first opens: the frame at once, each section as its skeleton until it loads. */
export function loadingPage(view: View, nonce: string) {
  return frame(view, nonce)
}

// The loader: asks for the sections, then puts them in one after another. The small texts go in
// with textContent; the sections are drawn (and everything people wrote escaped) on the server.
const LOADER = `;(()=>{const parts=[...document.querySelectorAll('[data-part]')];if(!parts.length)return;
const status=document.querySelector('[data-status]');const gap=matchMedia('(prefers-reduced-motion: reduce)').matches?0:240;
const u=new URL(location.href);u.searchParams.set('parts','1');u.hash='';
const fail=()=>{const el=parts[0];el.classList.remove('is-loading');el.removeAttribute('aria-busy');el.innerHTML='';const p=document.createElement('p');p.className='load-error';p.textContent='The numbers didn’t load. ';const a=document.createElement('a');a.href=location.href;a.textContent='Try again';p.append(a);el.append(p);parts.slice(1).forEach(x=>x.remove());if(status)status.textContent='The dashboard didn’t load.'};
fetch(u,{headers:{Accept:'application/json'}}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}).then(d=>{
for(const [k,v] of Object.entries(d.slots||{}))document.querySelectorAll('[data-slot="'+k+'"]').forEach(e=>{e.textContent=v});
parts.forEach((el,i)=>setTimeout(()=>{el.innerHTML=d.parts[el.dataset.part]||'';el.classList.remove('is-loading');el.classList.add('is-in');el.removeAttribute('aria-busy');
if(i===parts.length-1){if(status)status.textContent='The dashboard has loaded.';if(location.hash){const t=document.getElementById(location.hash.slice(1));t&&t.scrollIntoView()}}},i*gap))}).catch(fail)})()`

// The hover layer: one tooltip, its text put in with textContent (never as markup).
const SCRIPT = `(()=>{if(new URL(location.href).searchParams.has('key'))console.warn(${JSON.stringify(URL_KEY_WARNING)});const t=document.createElement('div');t.className='tip';t.setAttribute('role','tooltip');document.body.append(t);
const fill=el=>{const s=(el.getAttribute('data-tip')||'').split('|');t.textContent='';const b=document.createElement('b');b.textContent=s[0];const p=document.createElement('span');p.textContent=s.slice(1).join('|');t.append(b,p)};
const place=(x,y)=>{const r=t.getBoundingClientRect();let l=x+14,tp=y-r.height-12;if(l+r.width>innerWidth-8)l=x-r.width-14;if(tp<8)tp=y+16;t.style.left=l+'px';t.style.top=tp+'px'};
let on=null;const show=(el,x,y)=>{if(on!==el){on&&on.classList.remove('hover');on=el;el.classList.add('hover');fill(el)}t.classList.add('on');place(x,y)};
const hide=()=>{on&&on.classList.remove('hover');on=null;t.classList.remove('on')};
document.addEventListener('pointermove',e=>{const el=e.target.closest&&e.target.closest('[data-tip]');el?show(el,e.clientX,e.clientY):hide()});
document.addEventListener('focusin',e=>{const el=e.target.closest&&e.target.closest('[data-tip]');if(!el)return hide();const r=el.getBoundingClientRect();show(el,r.left+r.width/2,r.top)});
document.addEventListener('focusout',hide);addEventListener('scroll',hide,{passive:true})})()`

// The app's icon (public/favicon.svg), built into the page: its policy allows only built-in images.
const FAVICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="2" y="2" width="28" height="28" rx="7" fill="#08090a"/><rect x="3.5" y="3.5" width="25" height="25" rx="6" fill="none" stroke="#e4f222" stroke-width="2"/><text x="16" y="22" font-family="monospace" font-size="15" fill="#e4f222" text-anchor="middle">A</text></svg>')}`

const STYLE = `
:root{color-scheme:dark;--page:#08090a;--side:#0c0d0e;--card:#121314;--raise:#17181a;--line:#232528;--line-2:#2e3034;--text:#ededee;--text-2:#b4b8bf;--muted:#80858e;
--accent:#e4f222;--accent-ink:#0b0c0e;--accent-soft:rgba(228,242,34,.1);--pos:#3987e5;--neu:#4a4b4f;--neg:#e66767;--up:#0ca30c;--down:#e66767;--grid:#222427;--base:#383a3e;--track:#26282c;--neu-ink:#ffffff;--sk:#18191c;--sk-2:#24262a;--shadow:0 1px 0 rgba(255,255,255,.03) inset}
@media (prefers-color-scheme:light){:root{color-scheme:light;--page:#f4f5f7;--side:#ffffff;--card:#ffffff;--raise:#f7f8fa;--line:#e5e7eb;--line-2:#d7dae0;--text:#0b0c0e;--text-2:#40454d;--muted:#6b717b;
--accent:#5a6b00;--accent-ink:#ffffff;--accent-soft:rgba(90,107,0,.08);--pos:#2a78d6;--neu:#c9ccd1;--neg:#e34948;--up:#006300;--down:#c2412f;--grid:#eceef1;--base:#c3c6cc;--track:#e3e6ea;--neu-ink:#0b0c0e;--sk:#eceef1;--sk-2:#f7f8fa;--shadow:0 1px 2px rgba(15,23,42,.05)}}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:var(--page);color:var(--text);font:14.5px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}
small,.muted{color:var(--muted)}
.app{display:grid;grid-template-columns:232px minmax(0,1fr);min-height:100vh}
.side{position:sticky;top:0;height:100vh;display:flex;flex-direction:column;gap:22px;padding:22px 16px;background:var(--side);border-right:1px solid var(--line)}
.brand{display:flex;align-items:center;gap:10px;padding:0 6px}
.brand b{display:block;font-size:15px}
.brand small{display:block;font-size:12.5px}
.mark{display:grid;place-items:center;width:32px;height:32px;border-radius:9px;background:var(--accent);color:var(--accent-ink);font-weight:700}
nav{display:grid;gap:2px}
nav a{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:8px;color:var(--text-2);text-decoration:none;font-weight:500}
nav a:hover{background:var(--raise);color:var(--text)}
nav svg,.btn svg,.reply svg,.pill svg,.delta svg{flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
nav svg{width:16px;height:16px}
.count{margin-left:auto;font-size:12px;padding:1px 7px;border-radius:99px;background:var(--raise);color:var(--text-2);font-variant-numeric:tabular-nums}
.source{display:flex;flex-wrap:wrap;gap:6px;padding:12px;border:1px solid var(--line);border-radius:10px}
.source p{width:100%;margin:0 0 2px;font-size:12px;color:var(--muted)}
.live-dot{display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:500}
.live-dot::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--up)}
.side-note{margin:auto 6px 0;font-size:12px;color:var(--muted)}
main{padding:28px clamp(16px,3vw,40px) 48px;max-width:1800px;width:100%;min-width:0}
.head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:16px 24px}
h1{margin:0;font-size:26px;letter-spacing:-.02em;font-weight:650}
.head p{margin:4px 0 0;color:var(--text-2)}
.filters{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.segs{display:inline-flex;padding:3px;border-radius:10px;background:var(--card);border:1px solid var(--line)}
.seg{padding:6px 12px;border-radius:7px;font-size:13px;font-weight:500;color:var(--text-2);text-decoration:none;white-space:nowrap}
.seg:hover{color:var(--text)}
.seg.on{background:var(--raise);color:var(--text);box-shadow:inset 0 0 0 1px var(--line-2)}
.source .segs{display:grid;grid-template-columns:1fr 1fr;width:100%;background:var(--page)}
.source .seg{text-align:center;padding:6px 4px}
.btn{display:inline-flex;align-items:center;gap:7px;padding:8px 14px;border-radius:10px;background:var(--accent);color:var(--accent-ink);font-weight:600;font-size:13.5px;text-decoration:none}
.btn svg{width:15px;height:15px}
.updated{margin:10px 0 0;font-size:12.5px;color:var(--muted)}
.tiles{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin:18px 0 12px}
.tile{display:grid;gap:4px;padding:16px;border-radius:14px;background:var(--card);border:1px solid var(--line);box-shadow:var(--shadow);min-width:0}
.tile-l{font-size:13px;color:var(--text-2);font-weight:500}
.tile-v{font-size:30px;line-height:1.15;font-weight:650;letter-spacing:-.02em}
.tile-row{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:30px}
.tile-s{font-size:12.5px}
.delta{display:inline-flex;align-items:center;gap:4px;font-size:12.5px;font-weight:600;white-space:nowrap}
.delta small{display:none}
.delta svg{width:9px;height:9px;fill:currentColor;stroke:none}
.delta.up{color:var(--up)}
.delta.down{color:var(--down)}
.delta.flat{color:var(--muted);font-weight:500}
.spark{width:84px;height:26px;flex:none}
.spark polyline{fill:none;stroke:var(--muted);stroke-width:1.5;stroke-linejoin:round;stroke-linecap:round;opacity:.7}
.spark circle{fill:var(--accent);stroke:var(--card);stroke-width:2}
.duo{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:12px}
.card{padding:18px 20px;border-radius:14px;background:var(--card);border:1px solid var(--line);box-shadow:var(--shadow);min-width:0;margin-top:12px}
.duo .card{margin-top:0}
.card-h{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:4px 12px;margin-bottom:14px}
h2{margin:0;font-size:15.5px;font-weight:600}
.card-h small{font-size:12.5px}
.chart{width:100%;height:auto;display:block;overflow:visible}
.grid{stroke:var(--grid);stroke-width:1}
.base{stroke:var(--base);stroke-width:1}
.ytick{font-size:10.5px;fill:var(--muted);text-anchor:end;font-variant-numeric:tabular-nums}
.xtick{font-size:10.5px;fill:var(--muted);text-anchor:middle}
.cap{font-size:11px;fill:var(--text-2);text-anchor:middle;font-weight:600}
.col{fill:var(--accent)}
.hit{fill:transparent;cursor:default;outline:none}
.hit.hover,.hit:focus-visible{fill:var(--accent-soft)}
.as-table{margin-top:10px;font-size:13px}
.as-table summary{cursor:pointer;color:var(--muted);width:max-content}
.as-table table{width:100%;margin-top:8px;border-collapse:collapse;font-variant-numeric:tabular-nums}
.as-table th,.as-table td{padding:6px 8px;text-align:right;border-top:1px solid var(--line)}
.as-table th:first-child,.as-table td:first-child{text-align:left}
.as-table th{color:var(--muted);font-weight:500}
.jr{display:grid;grid-template-columns:28px minmax(0,1fr);gap:12px;align-items:center;padding:4px;border-radius:10px;outline:none}
.jr.hover,.jr:focus-visible{background:var(--raise)}
.jr-n{display:grid;place-items:center;width:28px;height:28px;border-radius:50%;font-size:12.5px;font-weight:600;color:var(--text-2);box-shadow:inset 0 0 0 1.5px var(--line-2)}
.jr:last-of-type .jr-n{background:var(--accent);color:var(--accent-ink);box-shadow:none}
.jr-top{display:flex;justify-content:space-between;gap:10px;align-items:flex-end;margin-bottom:6px}
.jr-top b{display:block;font-size:14px;font-weight:600}
.jr-top small{display:block;font-size:12px}
.jr-val{text-align:right;white-space:nowrap}
.jr-val b{display:inline;font-size:16px;margin-right:6px}
.jr-val small{display:inline;font-size:12.5px}
.jr-track{height:8px;border-radius:99px;background:var(--grid);overflow:hidden}
.jr-track i{display:block;height:100%;border-radius:99px;background:var(--accent)}
.jr-link{display:flex;gap:10px;align-items:center;margin:2px 0 2px 17px;padding:4px 0 4px 23px;border-left:1.5px dashed var(--line-2);font-size:12px;color:var(--muted)}
.jr-drop{padding:1px 8px;border-radius:99px;background:rgba(230,103,103,.12);color:var(--down);font-weight:500}
.feedback-grid{display:grid;gap:12px}
.sentiment{display:grid;grid-template-columns:1fr 1fr;gap:12px}

.sv-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
.sv{padding:16px 18px;border-radius:12px;background:var(--raise);border:1px solid var(--line)}
.sv-q{margin:0;font-weight:600}
.sv-n{font-size:12.5px;color:var(--muted);white-space:nowrap}
.sv-big{display:flex;align-items:baseline;gap:8px;margin:10px 0 12px;color:var(--text-2)}
.sv-big b{font-size:32px;line-height:1;font-weight:650;letter-spacing:-.02em;color:var(--text)}
.sv-empty{margin:12px 0 0;color:var(--muted)}
.sbar{display:flex;gap:2px;height:28px}
.sbar i{display:flex;align-items:center;min-width:6px;padding:0 9px;border-radius:4px;outline:none}
.sbar i.hover,.sbar i:focus-visible{filter:brightness(1.12)}
.sbar em{font-style:normal;font-size:12.5px;font-weight:600;color:#fff}
.sbar i.neu em{color:var(--neu-ink)}
.sv-net{margin-left:auto;font-size:12.5px;font-weight:600;color:var(--text-2);padding:2px 9px;border-radius:99px;background:var(--card);border:1px solid var(--line);white-space:nowrap;cursor:help}
.pos{background:var(--pos)}
.neu{background:var(--neu)}
.neg{background:var(--neg)}
.sv-foot{display:flex;flex-wrap:wrap;gap:4px 16px;margin:12px 0 0;font-size:13px;color:var(--text-2)}
.sv-foot span{display:inline-flex;align-items:center;gap:6px}
.sv-foot i{width:10px;height:10px;border-radius:3px}
.breakdowns{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;align-content:start}
.rk{padding:14px 16px;border-radius:12px;background:var(--raise);border:1px solid var(--line)}
.rk-h{margin:0 0 10px;font-size:12.5px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
.rk ul{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.rk li{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:baseline;gap:4px 10px;padding:3px 4px;font-size:13px;border-radius:6px;outline:none}
.rk li.hover,.rk li:focus-visible{background:var(--card)}
.rk-l{overflow-wrap:anywhere}
.rk-t{grid-column:1/-1;height:6px;border-radius:99px;background:var(--track);overflow:hidden}
.rk-t i{display:block;height:100%;border-radius:0 4px 4px 0;background:var(--pos)}
.rk li b{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.rk li b small{font-weight:400}
.chips{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:6px}
.chips-gap{flex:1}
.chip{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:99px;border:1px solid var(--line);color:var(--text-2);text-decoration:none;font-size:13px;font-weight:500}
.chip:hover{color:var(--text);border-color:var(--line-2)}
.chip.on{color:var(--text);background:var(--accent-soft);border-color:var(--accent)}
.chip small{font-variant-numeric:tabular-nums}
.rows{display:grid}
.row{display:grid;grid-template-columns:minmax(180px,1.1fr) minmax(170px,.9fr) minmax(0,2.2fr) 96px;gap:16px;align-items:start;padding:14px 4px;border-top:1px solid var(--line)}
.row:hover{background:linear-gradient(90deg,transparent,var(--raise) 8%,var(--raise) 92%,transparent)}
.who{display:flex;gap:10px;align-items:center;min-width:0}
.who b{display:block;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.who small{display:block;font-size:12.5px}
.who div{min-width:0}
.avatar{flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--accent-soft);color:var(--accent);font-weight:700;box-shadow:inset 0 0 0 1px var(--accent)}
.avatar.anon{background:var(--raise);color:var(--muted);box-shadow:inset 0 0 0 1px var(--line-2)}
.verdict{display:flex;flex-wrap:wrap;gap:6px}
.pill{display:inline-flex;align-items:center;gap:5px;padding:3px 9px 3px 7px;border-radius:99px;font-size:12.5px;font-weight:500;background:none;border:1px solid var(--line-2);color:var(--text)}
.pill svg{width:13px;height:13px;stroke-width:2}
.pill.pos svg{color:var(--pos)}
.pill.neg svg{color:var(--neg)}
.pill.neu svg{color:var(--muted)}
.msg p{margin:0 0 4px;white-space:pre-wrap;overflow-wrap:anywhere}
.msg small{font-size:12.5px}
.sit{display:inline-block;margin-right:8px;padding:0 7px;border-radius:5px;background:var(--raise);color:var(--text-2)}
.meta{display:grid;justify-items:end;gap:8px;font-size:12.5px;color:var(--muted)}
.reply{display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:8px;border:1px solid var(--line-2);color:var(--text);text-decoration:none;font-weight:500}
.reply:hover{border-color:var(--accent)}
.reply svg{width:13px;height:13px}
.empty{margin:18px 0 6px;color:var(--muted)}
.more{display:inline-block;margin-top:12px;font-weight:600;color:var(--text)}
.foot{margin:22px 0 0;font-size:12.5px;color:var(--muted)}
.tip{position:fixed;z-index:10;pointer-events:none;display:grid;gap:1px;padding:8px 11px;border-radius:9px;background:var(--text);color:var(--page);font-size:12.5px;box-shadow:0 8px 24px rgba(0,0,0,.3);opacity:0;transition:opacity .12s}
.tip.on{opacity:1}
.tip b{font-size:14px}
.tip span{opacity:.75}
a:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:6px}
@media (max-width:1180px){.tiles{grid-template-columns:repeat(3,minmax(0,1fr))}.breakdowns{grid-template-columns:1fr 1fr}}
@media (max-width:980px){.app{grid-template-columns:1fr}.side{position:static;height:auto;flex-direction:row;flex-wrap:wrap;align-items:center;gap:12px;border-right:0;border-bottom:1px solid var(--line);padding:14px 16px}nav{display:flex;flex-wrap:wrap}.source,.side-note{display:none}.duo{grid-template-columns:1fr}.row{grid-template-columns:1fr auto;gap:8px 12px}.verdict,.msg{grid-column:1/-1}.meta{grid-row:1;grid-column:2}}
@media (max-width:760px){.sentiment{grid-template-columns:1fr}}
@media (max-width:640px){.tiles{grid-template-columns:1fr 1fr}.tile:last-child{grid-column:1/-1}.tile-v{font-size:24px}.breakdowns{grid-template-columns:1fr}nav a{padding:6px 8px}.brand small{display:none}.chips-gap{display:none}.xtick,.ytick{font-size:21px}.xtick.alt,.cap{display:none}}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.sk{display:block;border-radius:6px;background:linear-gradient(90deg,var(--sk) 0%,var(--sk-2) 45%,var(--sk) 90%) 0 0/200% 100%;animation:skShine 1.3s linear infinite}
.sk-t{height:11px}
.sk-v{height:28px;width:55%;margin:4px 0}
.sk-h{height:15px;width:32%}
.sk-spark{height:22px;width:84px}
.sk-cols{display:flex;align-items:flex-end;justify-content:space-around;gap:8px;aspect-ratio:680/250;padding:12px 0 0 4%;border-bottom:1px solid var(--base)}
.sk-col{flex:1;max-width:24px;border-radius:4px 4px 0 0}
.sk-jr{display:grid;grid-template-columns:28px minmax(0,1fr);gap:12px;align-items:center;padding:13px 4px}
.sk-dot{width:28px;height:28px;border-radius:50%}
.sk-track{height:8px;border-radius:99px;margin-top:10px}
.sk-bar{height:28px;border-radius:4px}
.sk-chip{display:inline-block;height:28px;border-radius:99px;vertical-align:middle}
.sk-avatar{flex:none;width:34px;height:34px;border-radius:50%}
.part.is-in{animation:partIn .45s cubic-bezier(.2,.8,.2,1)}
.load-error{margin:12px 0 0;padding:16px 18px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--text-2)}
.load-error a{color:var(--accent);font-weight:600}
@keyframes skShine{from{background-position:100% 0}to{background-position:-100% 0}}
@keyframes partIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}.tip{transition:none}.sk{animation:none}.part.is-in{animation:none}}
`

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
