import { METRICS } from '../../data/landingContent'
import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import SectionHead from '../molecules/SectionHead'
import useSpotlight from '../../lib/hooks/useSpotlight'

const FACTS = [
  { label: 'Scope', value: '2–3 branches, one type of request' },
  { label: 'Duration', value: '1–2 weeks to prepare, 6–8 live, then review (~11 weeks)' },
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
    body: 'Staff use Assisa with real customers in 2–3 branches. Every week we review together: requests completed, accuracy, and whether customers understood.',
  },
  {
    when: 'Week 11 · Decide',
    title: 'See the results, then decide',
    body: 'A written decision made together, based on the numbers: roll out further, adjust, or stop. Nothing expands until this first workflow works.',
  },
]

/** The full pilot facts and timeline, on the Pilot page. The home page shows PilotTeaser. */
export default function PilotSection() {
  const { ref: spotRef, cardProps } = useSpotlight(PHASES.length)

  return (
    <>
      <section id="pilot" className="tight-top">
        <div className="wrap">
          <SectionHead title="The pilot at a glance." lede="Small enough to run safely, large enough to prove something, measured against your current process." />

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
              <p>Measured against your current manual process. If Assisa does not beat it, we revise or stop.</p>
            </div>
          </div>
        </div>
      </section>

      <section id="pilot-plan">
        <div className="wrap">
          <SectionHead title="About 11 weeks, agreed with your team." lede="Plan for 1–2 weeks to prepare, 6–8 weeks live with real customers, and a decision review. The final timeline is agreed with the pilot institution." />

          <div className="tl-bar" aria-hidden="true">
            <div className="tl-seg tl-prep"><span>Weeks 1–2</span><i /></div>
            <div className="tl-seg tl-live"><span>Weeks 3–10</span><i /></div>
            <div className="tl-seg tl-decide"><span>Week 11</span><i /></div>
          </div>

          <div ref={spotRef} className="tl-cards spot" role="group" aria-label="Pilot phases">
            {PHASES.map((phase, index) => (
              <article className={`mode mode-dark tl-card${index === PHASES.length - 1 ? ' is-decide' : ''}`} key={phase.when} {...cardProps(index)}>
                <div className="pc-label">{phase.when}</div>
                <h3>{phase.title}</h3>
                <p>{phase.body}</p>
              </article>
            ))}
          </div>

        </div>
      </section>

      <section className="tight-top">
        <div className="wrap">
          <div className="mid-cta">
            <div>
              <b>Discuss a pilot</b>
              <span>Talk through scope, timing, approvals and the baseline to measure.</span>
            </div>
            <Link className="btn btn-primary" to="/contact">Discuss a pilot <ArrowIcon /></Link>
          </div>
        </div>
      </section>
    </>
  )
}
