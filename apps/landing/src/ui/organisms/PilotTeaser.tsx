import type { CSSProperties } from 'react'
import { METRICS } from '../../data/landingContent'
import useInView from '../../lib/hooks/useInView'
import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import SectionHead from '../molecules/SectionHead'

// The short version of the pilot for the home page. Facts, timeline and FAQ live on /pilot.
const SCOPE = [
  { v: '2–3', l: 'branches' },
  { v: '1', l: 'type of request' },
  { v: '11', l: 'weeks at most, to a decision' },
]

// Widths follow the real plan: 2 weeks set-up, 8 live, 1 to decide.
const PHASES = [
  { key: 'prep', weeks: 2, when: 'Wk 1–2', what: 'Set up' },
  { key: 'live', weeks: 8, when: 'Wk 3–10', what: 'Live in branches' },
  { key: 'decide', weeks: 1, when: 'Wk 11', what: 'Decide' },
]

export default function PilotTeaser() {
  // The bar fills in, phase by phase, once the card is on screen.
  const [ref, inView] = useInView<HTMLDivElement>(0.4)

  return (
    <section id="pilot">
      <div className="wrap">
        <SectionHead
          title="Start with a small pilot."
          lede="2–3 branches, on the devices they already have, measured against your current process. Then you decide."
        />

        <div ref={ref} className={`tile pt${inView ? ' is-in' : ''}`}>
          <div className="pt-half">
            <div className="pt-head">
              <div className="pc-label">Proposed pilot · scope agreed with each institution</div>
            </div>
            <ul className="pt-scope">
              {SCOPE.map((item) => (
                <li key={item.l}><b>{item.v}</b><span>{item.l}</span></li>
              ))}
            </ul>
            <ol className="pt-bar" aria-label="Pilot timeline: weeks 1 to 2 set up, weeks 3 to 10 live in branches, week 11 decide">
              {PHASES.map((phase, index) => (
                <li key={phase.key} className={`pt-${phase.key}`} style={{ '--w': phase.weeks, '--i': index } as CSSProperties}>
                  <i />
                  <span><b>{phase.when}</b> {phase.what}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="pt-half pt-targets">
            <div className="pt-head">
              <div className="pc-label">What we measure</div>
              <span className="targets-tag">Targets, not results</span>
            </div>
            <ul>
              {METRICS.map((metric) => (
                <li key={metric.l}><b>{metric.v}</b><span>{metric.l}</span></li>
              ))}
            </ul>
          </div>

          <div className="pt-foot">
            <p>Targets are measured against an agreed baseline. If Assisa does not beat it, we revise or stop.</p>
            <div className="pt-actions">
              <Link className="pt-link" to="/pilot">See the full pilot programme <ArrowIcon /></Link>
              <Link className="btn btn-primary" to="/contact">Discuss a pilot <ArrowIcon /></Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
