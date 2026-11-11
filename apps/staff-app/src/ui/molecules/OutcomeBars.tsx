import type { outcomesToday } from '../../features/case/caseList'

// Today's cases by how they ended: one thin bar each, coloured by who it needed (the hour chart's
// two colours and its key), the count at the bar's end. The words carry it; nothing is colour alone.
export default function OutcomeBars({ outcomes }: { outcomes: ReturnType<typeof outcomesToday> }) {
  if (!outcomes.length) return null
  const max = Math.max(...outcomes.map((o) => o.count))
  return (
    <figure className="ob">
      <figcaption>How today’s cases ended</figcaption>
      <ul>
        {outcomes.map((o) => (
          <li key={o.label} aria-label={`${o.label}: ${o.count}, ${o.who === 'alone' ? 'by Assisa alone' : 'with a staff member'}`}>
            <span className="ob-k" aria-hidden="true">{o.label}</span>
            <span className="ob-track" aria-hidden="true">
              <i className={o.who === 'alone' ? 'is-alone' : 'is-person'} style={{ width: `${(o.count / max) * 100}%` }} />
            </span>
            <b aria-hidden="true">{o.count}</b>
          </li>
        ))}
      </ul>
    </figure>
  )
}
