import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import useInView from '../../lib/hooks/useInView'
import ArrowIcon from '../atoms/ArrowIcon'

// How a request's status moves, per PRD v1.2 §8 (steps 7–8, failure and fallback), §11 and §22.
// A request is never shown as Submitted until the institution's system acknowledges it.
const OUTCOMES = [
  { key: 'submitted', name: 'Submitted', when: 'Your system acknowledges it', then: 'Your own reference number is shown.' },
  { key: 'rejected', name: 'Rejected', when: 'Your system declines it', then: 'The reason is shown; staff follow your next step.' },
  { key: 'failed', name: 'Failed', when: 'Network or system unavailable', then: 'Not sent. Retry, or staff use your normal process. Duplicate prevention is being built.' },
]

type Geometry = { width: number; height: number; start: number; ends: number[] }

const ARROW = 7 // arrowhead length, px

export default function StatusFlow() {
  // Lights up left to right once it is on screen.
  const [ref, inView] = useInView<HTMLDivElement>(0.35)
  const branchRef = useRef<SVGSVGElement>(null)
  const pendingRef = useRef<HTMLDivElement>(null)
  const outcomeRefs = useRef<(HTMLLIElement | null)[]>([])
  const [geo, setGeo] = useState<Geometry | null>(null)

  // The branch lines are drawn from the real positions of the boxes, so each line
  // ends exactly in its arrowhead at the middle of its outcome, at any screen width.
  useLayoutEffect(() => {
    const svg = branchRef.current
    const pending = pendingRef.current
    if (!svg || !pending || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      const box = svg.getBoundingClientRect()
      if (!box.width || !box.height) {
        setGeo(null) // hidden: the flow is stacked on small screens
        return
      }
      const middle = (el: Element) => {
        const r = el.getBoundingClientRect()
        return r.top + r.height / 2 - box.top
      }
      setGeo({
        width: box.width,
        height: box.height,
        start: middle(pending),
        ends: outcomeRefs.current.map((li) => (li ? middle(li) : box.height / 2)),
      })
    }
    // ResizeObserver reports once on observe, then on every size change.
    const observer = new ResizeObserver(measure)
    observer.observe(svg)
    observer.observe(pending)
    outcomeRefs.current.forEach((li) => li && observer.observe(li))
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={ref} className={`sf${inView ? ' is-in' : ''}`} role="img" aria-label="Request status flow: Draft, then after the customer confirms and staff submit, Pending. Pending ends as Submitted when your system acknowledges it, Rejected when your system declines it, or Failed when the network or system is unavailable. With no acknowledgement it stays Pending.">
      <div className="sf-node sf-draft" style={{ '--i': 0 } as CSSProperties}>
        <b>Draft</b>
        <span>Being prepared with the customer</span>
      </div>

      <div className="sf-link" style={{ '--i': 1 } as CSSProperties} aria-hidden="true">
        <span className="sf-gate">Customer confirms</span>
        <span className="sf-arrow"><i /><ArrowIcon /></span>
        <span className="sf-gate sf-gate-sub">then staff submit</span>
      </div>

      <div ref={pendingRef} className="sf-node sf-pending" style={{ '--i': 2 } as CSSProperties}>
        <b>Pending</b>
        <span>Sent, waiting for your system</span>
        <em>No reply? It stays Pending, never “Submitted”.</em>
      </div>

      <svg ref={branchRef} className="sf-branch" aria-hidden="true" style={{ '--i': 3 } as CSSProperties}>
        {geo &&
          OUTCOMES.map((outcome, index) => {
            const { width: w, start: s } = geo
            const y = geo.ends[index]
            const tip = w - 1
            const end = tip - ARROW
            return (
              <g key={outcome.key} className={`sf-b-${outcome.key}`}>
                <path d={`M0 ${s} C${w * 0.5} ${s} ${w * 0.45} ${y} ${end} ${y}`} />
                <polygon points={`${end},${y - 4.5} ${tip},${y} ${end},${y + 4.5}`} />
              </g>
            )
          })}
      </svg>

      <ol className="sf-outcomes">
        {OUTCOMES.map((outcome, index) => (
          <li
            key={outcome.key}
            ref={(el) => {
              outcomeRefs.current[index] = el
            }}
            className={`sf-node sf-${outcome.key}`}
            style={{ '--i': 4 + index * 0.5 } as CSSProperties}
          >
            <small>{outcome.when}</small>
            <b>{outcome.name}</b>
            <span>{outcome.then}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
