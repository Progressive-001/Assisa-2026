// "Cost per conversation" on the demo dashboard (statsPage.ts): what one demo costs in OpenAI
// services, from costs.ts. Average, median and highest; where the money goes (listening,
// understanding, speaking); the latest conversations as columns; how many were measured; and the
// most the guests' daily cap could cost. Practice numbers are labelled as practice data.
//
// Drawn on the server like the rest of the page. Nothing here comes from what people wrote: only
// numbers, and the fixed words below.

import { SERVICES, type CostReport, type CostService } from './costs.ts'

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c])
/** Hover and focus details, as on the rest of the page: "value|what it is". */
const tip = (value: string, label: string) => `data-tip="${esc(`${value}|${label}`)}" tabindex="0"`
const num = (n: number) => n.toLocaleString('en-GB')

/** Dollars, with as many decimals as a small amount needs: $0.0021, $0.091, $12.40. */
export function usd(d: number) {
  if (!d) return '$0'
  if (d < 0.01) return `$${d.toFixed(4)}`
  if (d < 1) return `$${d.toFixed(3)}`
  return `$${d.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

const NAME: Record<CostService, string> = { listening: 'Listening', understanding: 'Understanding', speaking: 'Speaking' }
const WHAT: Record<CostService, string> = {
  listening: 'Turning what the guest says into text',
  understanding: 'Reading what the guest meant',
  speaking: 'Assisa’s voice',
}
const checkedOn = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** The latest conversations as stacked columns (oldest on the left), one colour per service. */
function latestChart(r: CostReport) {
  const list = [...r.latest].reverse()
  const totals = list.map((c) => SERVICES.reduce((n, s) => n + c.split[s], 0))
  const top = Math.max(...totals, 0)
  if (!top) return ''
  const steps = [0.0005, 0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10]
  const step = steps.find((s) => top / s <= 4) ?? Math.ceil(top / 4)
  const max = Math.ceil(top / step) * step
  const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9))
  const w = 720
  const plot = 200
  const left = 62
  const h = plot + 8
  const slot = (w - left) / Math.max(list.length, 12)
  const bw = Math.min(22, slot - 4)
  const y = (v: number) => plot - (v / max) * (plot - 10)
  const grid = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step)
    .map((v) => `<line x1="${left}" x2="${w}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="${v ? 'grid' : 'base'}"/><text x="${left - 8}" y="${(y(v) + 4).toFixed(1)}" class="ytick">$${v.toFixed(decimals)}</text>`)
    .join('')
  const cols = list
    .map((c, i) => {
      const cx = left + slot * i + slot / 2
      const x = +(cx - bw / 2).toFixed(1)
      let at = plot
      const parts = SERVICES.filter((s) => c.split[s] > 0)
      const segs = parts
        .map((s, k) => {
          const hgt = plot - y(c.split[s])
          const gap = k ? 2 : 0 // a thin gap of the card's colour between the parts
          const yTop = at - hgt
          const bh = Math.max(1, hgt - gap)
          at = yTop
          const isTop = k === parts.length - 1
          const r = isTop ? Math.min(4, bw / 2, bh) : 0
          const y0 = +yTop.toFixed(1)
          const y1 = +(yTop + bh).toFixed(1)
          return r
            ? `<path class="cs-${s}" d="M${x},${y1} V${(y0 + r).toFixed(1)} Q${x},${y0} ${(x + r).toFixed(1)},${y0} H${(x + bw - r).toFixed(1)} Q${x + bw},${y0} ${x + bw},${(y0 + r).toFixed(1)} V${y1} Z"/>`
            : `<rect class="cs-${s}" x="${x}" y="${y0}" width="${bw}" height="${(y1 - y0).toFixed(1)}"/>`
        })
        .join('')
      const when = new Date(c.at).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
      const detail = `${when} · ${c.done ? 'Full demo' : 'Stopped early'} · ${SERVICES.map((s) => `${NAME[s]} ${usd(c.split[s])}`).join(' · ')}`
      const hit = `<rect class="hit" x="${(cx - slot / 2).toFixed(1)}" y="0" width="${slot.toFixed(1)}" height="${plot}" ${tip(usd(totals[i]), detail)}/>`
      return `<g class="${c.done ? 'cs-done' : 'cs-early'}">${segs}</g>${hit}`
    })
    .join('')
  const legend = SERVICES.map((s) => `<span><i class="cs-${s}"></i>${NAME[s]}</span>`).join('')
  return `<div class="cost-latest">
<div class="cost-sub"><p class="rk-h">The latest ${list.length === 1 ? 'conversation' : `${list.length} conversations`}</p><p class="cost-legend">${legend}<span class="cost-faded"><i></i>Faded: stopped before Done</span></p></div>
<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Cost of the latest conversations">${grid}${cols}</svg>
<details class="as-table"><summary>Show as a table</summary><table><thead><tr><th>Began (Lagos)</th><th>Reached Done</th>${SERVICES.map((s) => `<th>${NAME[s]}</th>`).join('')}<th>Total</th></tr></thead><tbody>
${[...r.latest].map((c) => `<tr><td>${esc(new Date(c.at).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</td><td>${c.done ? 'Yes' : 'No'}</td>${SERVICES.map((s) => `<td>${usd(c.split[s])}</td>`).join('')}<td>${usd(SERVICES.reduce((n, s) => n + c.split[s], 0))}</td></tr>`).join('')}
</tbody></table></details>
</div>`
}

/** Where the money goes: one bar split by service, then each service's share and calls. */
function split(r: CostReport) {
  const total = SERVICES.reduce((n, s) => n + r.split[s], 0)
  const bar = SERVICES.filter((s) => r.split[s] > 0)
    .map((s) => `<i class="cs-${s}" style="flex:${((r.split[s] / total) * 100).toFixed(2)} 1 0" ${tip(`${usd(r.split[s])} · ${Math.round((r.split[s] / total) * 100)}%`, `${NAME[s]}, per conversation`)}></i>`)
    .join('')
  const rows = SERVICES.map((s) => {
    const share = total ? Math.round((r.split[s] / total) * 100) : 0
    const perCall = r.allTime.perCall[s]
    const calls = r.callsPer[s]
    return `<li><i class="cs-${s}" aria-hidden="true"></i><span class="cost-svc"><b>${NAME[s]}</b><small>${WHAT[s]}</small></span><span class="cost-val"><b>${usd(r.split[s])}</b><small>${share}%</small></span><small class="cost-calls">${calls ? `${calls.toFixed(calls < 10 ? 1 : 0)} calls` : 'No calls'}${perCall !== undefined ? ` · ${usd(perCall)} a call` : ''}</small></li>`
  }).join('')
  return `<div class="cost-split">
<p class="rk-h">Where it goes, per conversation</p>
<div class="sbar cost-bar" role="img" aria-label="${esc(SERVICES.map((s) => `${NAME[s]} ${usd(r.split[s])}`).join(', '))}">${bar}</div>
<ul class="cost-rows">${rows}</ul>
</div>`
}

/** The guests' daily cap, and the most it could cost a day. */
function cap(r: CostReport) {
  const c = r.cap
  if (c.limit === undefined) {
    return `<div class="cost-box"><span class="tile-l">The most a day under the guest cap</span><b class="tile-v">No cap</b><small>Guest caps are off on this server (GUEST_LIMITS=off), so there is no most. Keep them on for the public site.</small></div>`
  }
  if (c.most === undefined || !c.costliest) {
    return `<div class="cost-box"><span class="tile-l">The most a day under the guest cap</span><b class="tile-v">–</b><small>The cap is ${num(c.limit)} paid calls a day for all guests together. Its cost shows here once a call is measured.</small></div>`
  }
  const perCall = r.allTime.perCall[c.costliest] ?? 0
  return `<div class="cost-box"><span class="tile-l">The most a day under the guest cap</span><b class="tile-v">${usd(c.most)}<small> a day</small></b><small>The cap is ${num(c.limit)} paid calls a day for all guests together. That is if every one cost what an average ${NAME[c.costliest].toLowerCase()} call does (${usd(perCall)}, the costliest kind).${c.asMeasured !== undefined ? ` Used the way measured demos use it: about ${usd(c.asMeasured)} a day${c.demosPerDay ? `, ${num(c.demosPerDay)} full demos` : ''}.` : ''}</small></div>`
}

/** The section. Undefined report: this server doesn't measure costs. */
export function costSection(r: CostReport | undefined) {
  const head = `<div class="card-h"><h2>Cost per conversation</h2><small>What one demo costs in OpenAI services</small></div>`
  if (!r) return `<section class="card cost" id="costs">${head}<p class="empty">Costs aren’t measured on this server.</p></section>`
  const practice = r.practice
    ? `<p class="cost-practice" role="note"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5 14 13H2zM8 6.5v3M8 11.2v.1"/></svg><span><b>Practice data.</b> This server is in practice mode: these numbers come from made-up usage reported by the stand-in services, not from OpenAI, and nothing was spent.</span></p>`
    : ''
  const note = `<p class="cost-note">Estimated from OpenAI’s usage numbers and published prices, checked ${esc(checkedOn(r.checked))} (<a href="${esc(r.source)}" rel="noreferrer">price list</a>). Only numbers are kept for each conversation: no words, audio or personal details.${r.unpriced ? ` ${num(r.unpriced)} call${r.unpriced === 1 ? '' : 's'} had no usage report (for example, cut short) or no price, and ${r.unpriced === 1 ? 'isn’t' : 'aren’t'} in these sums.` : ''}</p>`
  if (r.basis === 'none') {
    return `<section class="card cost" id="costs">${head}${practice}<p class="empty">No conversations measured yet. Each guest demo’s listening, understanding and speaking are added up as it happens: run a demo to the end and it shows up here.</p><div class="cost-foot cost-alone">${cap(r)}</div>${note}</section>`
  }
  const of = r.basis === 'full' ? 'per full demo' : 'per conversation'
  const basis =
    r.basis === 'full'
      ? `Of the last ${num(r.measured)} full demo${r.measured === 1 ? '' : 's'} (reached Done)`
      : `No full demo yet: of every conversation so far (${num(r.measured)})`
  const stat = (label: string, value: number, sub: string) => `<div class="cost-stat"><span class="tile-l">${label}</span><b class="tile-v">${usd(value)}</b><small>${sub}</small></div>`
  const measured = `<div class="cost-box"><span class="tile-l">Conversations measured</span><b class="tile-v">${num(r.full + r.early)}</b><small>${num(r.full)} full demo${r.full === 1 ? '' : 's'} (reached Done) · ${num(r.early)} stopped early${r.early ? `, about ${usd(r.earlyAverage)} each` : ''}. All time: ${num(r.allTime.conversations)} conversation${r.allTime.conversations === 1 ? '' : 's'}, ${usd(r.allTime.dollars)} in all.</small></div>`
  return `<section class="card cost" id="costs">${head}${practice}
<p class="cost-basis">${basis}</p>
<div class="cost-grid">
<div class="cost-main">
<div class="cost-stats">${stat('Average', r.average, of)}${stat('Median', r.median, 'half cost less than this')}${stat('Highest', r.highest, 'the costliest one')}</div>
<div class="cost-foot">${measured}${cap(r)}</div>
</div>
${split(r)}
</div>
${latestChart(r)}
${note}
</section>`
}

const sk = (cls: string, style = '') => `<i class="sk ${cls}"${style ? ` style="${style}"` : ''}></i>`
/** The section's skeleton while it loads: three numbers, a split bar, columns. */
export const COST_SKELETON = `<section class="card cost"><div class="card-h">${sk('sk-h')}${sk('sk-t', 'width:24%')}</div><div class="cost-grid"><div class="cost-stats">${Array.from({ length: 3 }, () => `<div class="cost-stat">${sk('sk-t', 'width:50%')}${sk('sk-v')}${sk('sk-t', 'width:70%')}</div>`).join('')}</div><div class="cost-split">${sk('sk-t', 'width:40%')}${sk('sk-bar', 'margin-top:12px')}${[70, 55, 62].map((w) => sk('sk-t', `width:${w}%;margin-top:16px`)).join('')}</div></div></section>`

// One property per line, as in the app's stylesheets. The colours are a validated three-hue
// categorical set (blue, orange, aqua), stepped for the dark and the light page.
export const COST_STYLE = `
:root {
  --cs-listening: #3987e5;
  --cs-understanding: #d95926;
  --cs-speaking: #199e70;
  --cs-warn-bg: rgba(228, 242, 34, 0.08);
  --cs-warn-line: rgba(228, 242, 34, 0.35);
}
@media (prefers-color-scheme: light) {
  :root {
    --cs-listening: #2a78d6;
    --cs-understanding: #eb6834;
    --cs-speaking: #1baf7a;
    --cs-warn-bg: rgba(90, 107, 0, 0.07);
    --cs-warn-line: rgba(90, 107, 0, 0.35);
  }
}
.cs-listening {
  fill: var(--cs-listening);
  background: var(--cs-listening);
}
.cs-understanding {
  fill: var(--cs-understanding);
  background: var(--cs-understanding);
}
.cs-speaking {
  fill: var(--cs-speaking);
  background: var(--cs-speaking);
}
.cs-early {
  opacity: 0.45;
}
.cost-practice {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  margin: 0 0 14px;
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--cs-warn-bg);
  border: 1px solid var(--cs-warn-line);
  color: var(--text-2);
}
.cost-practice b {
  color: var(--text);
}
.cost-practice svg {
  flex: none;
  width: 16px;
  height: 16px;
  margin-top: 3px;
  fill: none;
  stroke: var(--accent);
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.cost-basis {
  margin: -6px 0 14px;
  font-size: 13px;
  color: var(--muted);
}
.cost-grid {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  gap: 12px;
}
.cost-main {
  display: grid;
  align-content: start;
  gap: 12px;
  min-width: 0;
}
.cost-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.cost-stat,
.cost-box,
.cost-split {
  display: grid;
  align-content: start;
  gap: 4px;
  padding: 16px 18px;
  border-radius: 12px;
  background: var(--raise);
  border: 1px solid var(--line);
  min-width: 0;
}
.cost-stat small,
.cost-box small {
  font-size: 12.5px;
}
.cost-box .tile-v small {
  font-size: 14px;
  font-weight: 500;
  letter-spacing: 0;
}
.cost-split .rk-h {
  margin-bottom: 4px;
}
.cost-bar {
  height: 14px;
  margin: 4px 0 6px;
}
.cost-bar i {
  padding: 0;
  min-width: 4px;
}
.cost-rows {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 10px;
}
.cost-rows li {
  display: grid;
  grid-template-columns: 10px minmax(0, 1fr) auto;
  gap: 2px 10px;
  align-items: baseline;
}
.cost-rows li > i {
  width: 10px;
  height: 10px;
  border-radius: 3px;
}
.cost-svc b,
.cost-svc small {
  display: block;
}
.cost-svc b {
  font-weight: 600;
}
.cost-svc small {
  font-size: 12px;
}
.cost-val {
  text-align: right;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.cost-val b {
  margin-right: 6px;
}
.cost-val small {
  font-size: 12.5px;
}
.cost-calls {
  grid-column: 2 / -1;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.cost-latest {
  margin-top: 18px;
}
.cost-sub {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: 4px 16px;
  margin-bottom: 8px;
}
.cost-sub .rk-h {
  margin: 0;
}
.cost-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  margin: 0;
  font-size: 12.5px;
  color: var(--text-2);
}
.cost-legend span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.cost-legend i {
  width: 10px;
  height: 10px;
  border-radius: 3px;
}
.cost-faded i {
  background: var(--muted);
  opacity: 0.45;
}
.cost-foot {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.cost-latest .ytick {
  font-size: 9px;
}
.cost-alone {
  grid-template-columns: minmax(0, 1fr);
  max-width: 560px;
  margin-top: 14px;
}
.cost-note {
  margin: 14px 0 0;
  font-size: 12.5px;
  color: var(--muted);
}
.cost-note a {
  color: var(--text-2);
}
@media (max-width: 1180px) {
  .cost-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 640px) {
  .cost-stats {
    grid-template-columns: 1fr 1fr;
  }
  .cost-stat:first-child {
    grid-column: 1 / -1;
  }
  .cost-foot {
    grid-template-columns: 1fr;
  }
  .cost-latest .ytick {
    font-size: 22px;
  }
}
`
