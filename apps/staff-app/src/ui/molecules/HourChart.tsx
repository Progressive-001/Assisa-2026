import { useState } from 'react'
import type { HourBucket } from '../../features/case/caseList'

const pad = (n: number) => String(n).padStart(2, '0')
const span = (h: number) => `${pad(h)}:00–${pad((h + 1) % 24)}:00`
const cases = (n: number) => `${n} ${n === 1 ? 'case' : 'cases'}`

/** Clean steps for the count axis: 0, 1, 2… or 0, 2, 4… */
function ticksFor(max: number): number[] {
  const step = max <= 4 ? 1 : max <= 8 ? 2 : max <= 20 ? 5 : 10
  const top = Math.max(step, Math.ceil(max / step) * step)
  const ticks: number[] = []
  for (let v = 0; v <= top; v += step) ticks.push(v)
  return ticks
}

/** One hour in words, for its tooltip, its focus and the table. */
const hourWords = (b: HourBucket) =>
  `${span(b.hour)}: ${b.alone} solved by Assisa alone, ${b.person} needed a staff member${b.open ? `, ${b.open} being looked into` : ''}`

// Today's cases hour by hour, stacked: solved by Assisa alone (lime, at the base) and those that
// needed a staff member (quiet grey, on top), with a 2px gap between. Each hour has its own tooltip,
// on hover and on keyboard focus; the busiest hour carries its total; a table shows every number.
export default function HourChart({ hours }: { hours: HourBucket[] }) {
  const [table, setTable] = useState(false)
  const totals = hours.map((b) => b.alone + b.person)
  const ticks = ticksFor(Math.max(1, ...totals))
  const top = ticks[ticks.length - 1]
  const peak = totals.indexOf(Math.max(...totals))
  const any = totals.some(Boolean)
  return (
    <figure className="hc">
      <div className="hc-head">
        <figcaption>Cases by the hour</figcaption>
        <ul className="hc-legend" aria-label="Key">
          <li>
            <i className="is-alone" aria-hidden="true" />
            Solved by Assisa alone
          </li>
          <li>
            <i className="is-person" aria-hidden="true" />
            Needed a staff member
          </li>
        </ul>
        <button type="button" className="hc-toggle" aria-pressed={table} aria-label={table ? 'Show as a chart' : 'Show as a table'} data-tip={table ? 'Show as a chart' : 'Show as a table'} onClick={() => setTable((t) => !t)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {table ? <path d="M5 19V11M10 19V6M15 19v-5M20 19V9M3.5 19.5h17" /> : <path d="M4 5.5h16v13H4v-13ZM4 10h16M4 14.5h16M10 5.5v13" />}
          </svg>
        </button>
      </div>

      {table ? (
        <table className="hc-table">
          <caption className="sr-only">Today’s cases by the hour</caption>
          <thead>
            <tr>
              <th scope="col">Hour</th>
              <th scope="col">By Assisa alone</th>
              <th scope="col">With a staff member</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {hours.map((b, i) => (
              <tr key={b.hour} className={b.now ? 'is-now' : undefined}>
                <th scope="row">{span(b.hour)}</th>
                <td>{b.alone}</td>
                <td>{b.person}</td>
                <td>{totals[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="hc-plot" style={{ ['--cols' as string]: hours.length }}>
          <div className="hc-grid" aria-hidden="true">
            {ticks.map((v) => (
              <span key={v} style={{ bottom: `${(v / top) * 100}%` }}>
                <em>{v}</em>
              </span>
            ))}
          </div>
          <ol className="hc-bars" aria-label="Today’s cases by the hour">
            {hours.map((b, i) => {
              const total = totals[i]
              return (
                <li key={b.hour} className={`hc-col${b.now ? ' is-now' : ''}${i === 0 ? ' is-first' : ''}${i === hours.length - 1 ? ' is-last' : ''}`} tabIndex={0} aria-label={hourWords(b)}>
                  <span className="hc-slot" aria-hidden="true">
                    {total > 0 && (
                      <span className="hc-stack" style={{ height: `${(total / top) * 100}%` }}>
                        {b.alone > 0 && <i className="is-alone" style={{ flexGrow: b.alone }} />}
                        {b.person > 0 && <i className="is-person" style={{ flexGrow: b.person }} />}
                        {any && i === peak && <em className="hc-peak">{total}</em>}
                      </span>
                    )}
                  </span>
                  <span className="hc-x" aria-hidden="true">{b.now ? 'Now' : pad(b.hour)}</span>
                  <span className="hc-tip" aria-hidden="true">
                    <span className="hc-tip-h">{span(b.hour)}</span>
                    <span className="hc-tip-r">
                      <i className="is-alone" />
                      <b>{b.alone}</b> solved by Assisa alone
                    </span>
                    <span className="hc-tip-r">
                      <i className="is-person" />
                      <b>{b.person}</b> needed a staff member
                    </span>
                    {b.open > 0 && <span className="hc-tip-r is-open">{cases(b.open)} being looked into</span>}
                  </span>
                </li>
              )
            })}
          </ol>
        </div>
      )}
    </figure>
  )
}
