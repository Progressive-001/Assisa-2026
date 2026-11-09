// "Forms read" on the demo dashboard (statsPage.ts): how many blank forms staff uploaded, and the
// tokens and dollars reading them used (formUsage.ts). The latest uploads as a table. Practice
// uploads (nothing spent) are counted apart.
//
// Drawn on the server like the rest of the page; every value is escaped.

import { usd } from './costPage.ts'
import type { FormReading, FormUsageReport } from './formUsage.ts'

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c])
const num = (n: number) => Math.round(n).toLocaleString('en-GB')
/** A token count, short: 12,400 → "12.4k". */
const tokens = (n: number) => (n >= 10_000 ? `${(n / 1000).toFixed(n >= 100_000 ? 0 : 1)}k` : num(n))
const when = (at: number) => new Date(at).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function row(r: FormReading) {
  const used = r.textIn + r.cachedIn + r.textOut
  const pidgin = r.step === 'pidgin'
  const result = r.practice ? '<span class="fu-tag">Practice</span>' : r.ok ? `<span class="fu-tag is-ok">${pidgin ? 'Pidgin written' : 'Read'}</span>` : `<span class="fu-tag is-bad">${esc(r.why ?? 'Didn’t work')}</span>`
  // What was found on each page: a page with nothing may have been skipped.
  const empty = (r.perPage ?? []).flatMap((n, i) => (n ? [] : [i + 1]))
  const byPage = r.perPage?.length
    ? `${r.perPage.map((n, i) => `<span class="fu-pg${n ? '' : ' is-none'}">p${i + 1} ${num(n)}</span>`).join('')}${empty.length ? `<small class="fu-warn">Nothing found on page ${empty.join(', ')}</small>` : ''}`
    : r.questions !== undefined
      ? `${num(r.questions)}`
      : '–'
  return `<tr>
<td class="fu-when">${esc(when(r.at))}</td>
<td class="fu-name">${esc(r.name)}<small>${pidgin ? `Questions written in Pidgin · ${esc(r.by)}` : esc(r.by)}</small></td>
<td class="fu-n">${pidgin ? '–' : num(r.pages)}</td>
<td class="fu-found">${r.questions !== undefined && r.perPage?.length ? `<b>${num(r.questions)}</b>` : ''}${byPage}</td>
<td class="fu-n" title="${esc(`${num(r.textIn)} in · ${num(r.cachedIn)} cached · ${num(r.textOut)} out`)}">${used ? tokens(used) : '–'}</td>
<td class="fu-n">${r.practice ? '$0' : r.dollars === undefined ? '–' : usd(r.dollars)}</td>
<td>${result}</td>
</tr>`
}

/** The section. Undefined report: this server doesn't keep form readings. */
export function formsSection(r: FormUsageReport | undefined) {
  const head = `<div class="card-h"><h2>Forms read</h2><small>Blank forms staff uploaded, and what reading them used</small></div>`
  if (!r) return `<section class="card cost" id="forms">${head}<p class="empty">Form readings aren’t kept on this server.</p></section>`
  const p = r.period
  const practice = r.practice
    ? `<p class="cost-practice" role="note"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5 14 13H2zM8 6.5v3M8 11.2v.1"/></svg><span><b>${num(r.practice)} practice upload${r.practice === 1 ? '' : 's'}</b> in the last ${r.days} days: read in practice mode, so nothing was spent. ${r.practice === 1 ? 'It isn’t' : 'They aren’t'} in the numbers below.</span></p>`
    : ''
  if (!p.readings && !r.latest.length) {
    return `<section class="card cost" id="forms">${head}${practice}<p class="empty">No forms uploaded in the last ${r.days} days. Each upload in the staff console’s Forms is counted here, with the tokens and dollars its reading used.</p></section>`
  }
  const stat = (label: string, value: string, sub: string) => `<div class="cost-stat"><span class="tile-l">${label}</span><b class="tile-v">${value}</b><small>${sub}</small></div>`
  const allTokens = p.textIn + p.cachedIn + p.textOut
  const stats = `<div class="fu-stats">
${stat('Forms uploaded', num(p.readings), `${num(p.ok)} read${p.failed ? ` · ${num(p.failed)} didn’t work` : ''}`)}
${stat('Tokens used', tokens(allTokens), `${tokens(p.textIn)} in · ${tokens(p.cachedIn)} cached · ${tokens(p.textOut)} out`)}
${stat('Cost', usd(p.dollars), p.perForm !== undefined ? `about ${usd(p.perForm)} for each form read` : 'no form read yet')}
${stat('Pages read', num(p.pages), p.seconds !== undefined ? `about ${Math.round(p.seconds)} s to read a form${p.tokensPerForm ? `, ${tokens(p.tokensPerForm)} tokens` : ''}` : '–')}
</div>`
  const table = r.latest.length
    ? `<p class="rk-h fu-h">Latest uploads</p>
<div class="fu-scroll"><table class="fu-table">
<thead><tr><th scope="col">When (Lagos)</th><th scope="col">Form · uploaded by</th><th scope="col" class="fu-n">Pages</th><th scope="col">Questions found, by page</th><th scope="col" class="fu-n">Tokens</th><th scope="col" class="fu-n">Cost</th><th scope="col">Result</th></tr></thead>
<tbody>${r.latest.map(row).join('')}</tbody>
</table></div>`
    : ''
  const a = r.allTime
  const note = `<p class="cost-note">All time: ${num(a.readings)} form${a.readings === 1 ? '' : 's'} uploaded, ${num(a.ok)} read, ${num(a.pages)} pages, ${tokens(a.tokens)} tokens, ${usd(a.dollars)}. Estimated from OpenAI’s usage numbers and published prices. Writing each form’s questions in Pidgin is in the tokens and cost too. A reading that didn’t work is counted too: it still used tokens.${p.unpriced ? ` ${num(p.unpriced)} had no usage report (no reply in time), so ${p.unpriced === 1 ? 'isn’t' : 'aren’t'} in the cost.` : ''}</p>`
  return `<section class="card cost" id="forms">${head}${practice}${stats}${table}${note}</section>`
}

const sk = (cls: string, style = '') => `<i class="sk ${cls}"${style ? ` style="${style}"` : ''}></i>`
/** The section's skeleton while it loads: four numbers and a few rows. */
export const FORMS_SKELETON = `<section class="card cost"><div class="card-h">${sk('sk-h')}${sk('sk-t', 'width:28%')}</div><div class="fu-stats">${Array.from({ length: 4 }, () => `<div class="cost-stat">${sk('sk-t', 'width:50%')}${sk('sk-v')}${sk('sk-t', 'width:70%')}</div>`).join('')}</div>${[90, 80, 85].map((w) => sk('sk-t', `width:${w}%;margin-top:16px`)).join('')}</section>`

// One property per line, as in the app's stylesheets.
export const FORMS_STYLE = `
.fu-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.fu-h {
  margin-top: 20px;
}
.fu-scroll {
  overflow-x: auto;
}
.fu-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.fu-table th {
  text-align: left;
  font-weight: 500;
  font-size: 12px;
  color: var(--muted);
  padding: 8px 10px;
  border-bottom: 1px solid var(--line);
  white-space: nowrap;
}
.fu-table td {
  padding: 10px;
  border-bottom: 1px solid var(--line);
  vertical-align: top;
  color: var(--text-2);
}
.fu-table .fu-n {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.fu-when {
  white-space: nowrap;
}
.fu-name {
  color: var(--text);
  min-width: 180px;
}
.fu-name small {
  display: block;
  margin-top: 2px;
  font-size: 12px;
}
.fu-found {
  min-width: 150px;
}
.fu-found b {
  margin-right: 8px;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}
.fu-pg {
  display: inline-block;
  margin: 0 4px 4px 0;
  padding: 1px 6px;
  border-radius: 6px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  background: var(--raise);
  border: 1px solid var(--line);
}
.fu-pg.is-none {
  color: var(--cs-understanding);
  border-color: var(--cs-understanding);
}
.fu-warn {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  color: var(--cs-understanding);
}
.fu-tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 99px;
  font-size: 12px;
  white-space: nowrap;
  background: var(--raise);
  border: 1px solid var(--line);
  color: var(--text-2);
}
.fu-tag.is-ok {
  color: var(--cs-speaking);
  border-color: var(--cs-speaking);
}
.fu-tag.is-bad {
  color: var(--cs-understanding);
  border-color: var(--cs-understanding);
}
@media (max-width: 900px) {
  .fu-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
`
