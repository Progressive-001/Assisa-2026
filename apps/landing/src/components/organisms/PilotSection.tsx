import { METRICS } from '../../data/landingContent'
import ArrowIcon from '../atoms/ArrowIcon'
import useSpotlight from '../../hooks/useSpotlight'

const FACTS = [
  { label: 'Scope', value: '2–3 branches, one type of request' },
  { label: 'Duration', value: '1–2 weeks to prepare, 6–8 weeks live' },
  { label: 'Volume', value: '150–300 assisted requests' },
  { label: 'Connects to', value: 'Your existing system, the way you approve' },
]

const PHASES = [
  {
    when: 'Weeks 1–2 · Set up',
    title: 'We learn your process',
    body: 'We map one type of request and every field it needs, time how long it takes today, get your approvals, and train the branch staff.',
  },
  {
    when: 'Weeks 3–10 · Live',
    title: 'Real customers, real branches',
    body: 'Staff use Assista with real customers in 2–3 branches. Every week we review together: requests completed, accuracy, and whether customers understood.',
  },
  {
    when: 'Week 11 · Decide',
    title: 'See the results, then decide',
    body: 'A written decision made together, based on the numbers: roll out further, adjust, or stop. Nothing expands until this first workflow works.',
  },
]

type PilotSectionProps = {
  /** Hide the opening heading when the page already has one (the Pilot page). */
  intro?: boolean
}

export default function PilotSection({ intro = true }: PilotSectionProps) {
  const { ref: spotRef, cardProps } = useSpotlight(PHASES.length)

  return (
    <>
      <section id="pilot">
        <div className="wrap">
          {intro && (
            <>
              <h2>Try it in a few branches first. See the results.</h2>
              <p className="lede" style={{ maxWidth: 780 }}>No big launch and no new hardware. We start with one type of request in 2–3 branches, on the laptops and tablets they already have. We time your current process first, so you can see exactly what Assista improves.</p>
            </>
          )}

          <div className="pilot-card">
            <dl className="pilot-facts">
              {FACTS.map((fact) => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>

            <div className="pilot-measure">
              <div className="pilot-measure-head">
                <span>What we measure</span>
                <span className="targets-tag">Targets, not results</span>
              </div>
              <ul>
                {METRICS.map((metric) => (
                  <li key={metric.l}><b>{metric.v}</b><span>{metric.l}</span></li>
                ))}
              </ul>
              <p>Measured against your current manual process. If Assista does not beat it, we revise or stop.</p>
            </div>
          </div>
        </div>
      </section>

      <section id="pilot-plan">
        <div className="wrap">
          <h2>How the pilot runs, week by week.</h2>
          <p className="lede" style={{ maxWidth: 780 }}>Two weeks to set up, up to eight weeks live with real customers, then you decide: continue, change, or stop.</p>

          <div className="tl-bar" aria-hidden="true">
            <div className="tl-seg tl-prep"><span>Weeks 1–2</span><i /></div>
            <div className="tl-seg tl-live"><span>Weeks 3–10</span><i /></div>
            <div className="tl-seg tl-decide"><span>Week 11</span><i /></div>
          </div>

          <div ref={spotRef} className="tl-cards spot">
            {PHASES.map((phase, index) => (
              <article className={`mode mode-dark tl-card${index === PHASES.length - 1 ? ' is-decide' : ''}`} key={phase.when} {...cardProps(index)}>
                <div className="pc-label">{phase.when}</div>
                <h3>{phase.title}</h3>
                <p>{phase.body}</p>
              </article>
            ))}
          </div>

          <div className="mid-cta">
            <div>
              <b>Ready to map your first workflow?</b>
              <span>A 45-minute working session with your sponsor, compliance and operations leads.</span>
            </div>
            <a className="btn btn-primary" href="#pilot-contact">Book a pilot session <ArrowIcon /></a>
          </div>
        </div>
      </section>
    </>
  )
}
