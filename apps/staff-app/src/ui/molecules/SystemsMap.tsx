import { useEffect, useState } from 'react'
import { trustWords, type SystemId, type SystemToday } from '../../features/case/liveRuns'
import { mayAct, POLICY } from '../../features/resolve/policy'
import { naira } from '../../features/case/caseWords'

/** Where each system sits around Assisa (the map is 400 × 300). */
const AT: Record<SystemId, { x: number; y: number }> = {
  core: { x: 200, y: 40 },
  nibss: { x: 330, y: 116 },
  atm: { x: 284, y: 258 },
  cards: { x: 116, y: 258 },
  complaints: { x: 70, y: 116 },
}
const MID = { x: 200, y: 150 }
const W = 120
const H = 46

/** "just now", "4 min ago", "15:02". */
function agoWords(at: number | undefined, now: number) {
  if (at === undefined) return 'no calls yet'
  const min = Math.floor((now - at) / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  return new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

/** True when the person asked for less motion. */
function useReducedMotion() {
  const [reduce, setReduce] = useState(false)
  useEffect(() => {
    const q = window.matchMedia('(prefers-reduced-motion: reduce)')
    const seen = () => setReduce(q.matches)
    seen()
    q.addEventListener('change', seen)
    return () => q.removeEventListener('change', seen)
  }, [])
  return reduce
}

// The bank's systems Assisa talks to, around her: each with a health dot, today's calls and when it
// last answered. While a run is asking one, a dot travels along the line to it (a steady highlight
// with reduced motion). Under it, what she may do alone, from the bank's rules.
export default function SystemsMap({ systems, active, now, pretend }: { systems: SystemToday[]; active: Set<SystemId>; now: number; pretend: boolean }) {
  const reduce = useReducedMotion()
  const said = systems.map((s) => `${s.name}: ${s.calls} ${s.calls === 1 ? 'call' : 'calls'} today, ${s.health === 'ok' ? 'answering' : 'not answering'}${active.has(s.id) ? ', in use now' : ''}`).join('; ')
  return (
    <div className="sm">
      <div className="ws-head">
        <h2>
          Bank systems
          {pretend && <span className="sm-pretend">(pretend bank)</span>}
        </h2>
        <span className="ws-note">{active.size ? `${active.size} in use now` : 'All answering'}</span>
      </div>
      <figure className="sm-fig">
        <svg className="sm-map" viewBox="0 0 400 300" role="img" aria-label={`Assisa connected to the bank’s systems. ${said}`}>
          {systems.map((s) => {
            const p = AT[s.id]
            const path = `M${MID.x} ${MID.y} L${p.x} ${p.y}`
            const on = active.has(s.id)
            return (
              <g key={s.id} className={`sm-link${on ? ' is-on' : ''}`}>
                <path d={path} />
                {on && !reduce && (
                  <circle r="3.2" className="sm-dot">
                    <animateMotion dur="1.1s" repeatCount="indefinite" path={path} />
                  </circle>
                )}
              </g>
            )
          })}
          <g className={`sm-me${active.size ? ' is-on' : ''}`}>
            <circle className="sm-halo" cx={MID.x} cy={MID.y} r="44" />
            <circle className="sm-ring" cx={MID.x} cy={MID.y} r="31" />
            <circle className="sm-core" cx={MID.x} cy={MID.y} r="26" />
            <text x={MID.x} y={MID.y + 6} textAnchor="middle" className="sm-mark">
              A
            </text>
            <text x={MID.x} y={MID.y + 52} textAnchor="middle" className="sm-me-name">
              Assisa
            </text>
          </g>
          {systems.map((s) => {
            const p = AT[s.id]
            return (
              <g key={s.id} className={`sm-node${active.has(s.id) ? ' is-on' : ''}`} transform={`translate(${p.x - W / 2} ${p.y - H / 2})`}>
                <rect width={W} height={H} rx="11" />
                <circle cx="14" cy="17" r="3.5" className={`sm-health is-${s.health}`} />
                <text x="24" y="21" className="sm-name">
                  {s.name}
                </text>
                <text x="14" y="36" className="sm-meta">
                  {s.calls} {s.calls === 1 ? 'call' : 'calls'} · {agoWords(s.lastAt, now)}
                </text>
              </g>
            )
          })}
        </svg>
        {/* On a phone the map is a list */}
        <ul className="sm-list">
          {systems.map((s) => (
            <li key={s.id} className={active.has(s.id) ? 'is-on' : ''}>
              <i className={`sm-health is-${s.health}`} aria-hidden="true" />
              <b>{s.name}</b>
              <span>
                {s.calls} {s.calls === 1 ? 'call' : 'calls'} · {agoWords(s.lastAt, now)}
              </span>
            </li>
          ))}
        </ul>
      </figure>
      <p className="trust">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3.5 19 6v5.5c0 4.2-2.9 7.4-7 9-4.1-1.6-7-4.8-7-9V6l7-2.5ZM9 12l2.2 2.2L15.5 10" />
        </svg>
        <span>{trustWords()}</span>
        <span
          className="trust-info"
          tabIndex={0}
          role="img"
          aria-label="About these rules"
          data-tip={
            mayAct(POLICY)
              ? `The bank sets what Assisa may do alone. She reverses a clear double charge up to ${naira(POLICY.reverseDuplicateAloneUpTo)} and blocks a card at once to protect the customer. Moving any other money back waits for a staff member’s approval.`
              : 'The bank sets how far Assisa goes. On “watch” she reads the bank’s systems, explains what she found and prepares the next step. A staff member confirms every action: money back, a card blocked, a dispute with another bank.'
          }
        >
          i
        </span>
      </p>
    </div>
  )
}
