import { METRICS } from '../../data/landingContent'
import ArrowIcon from '../atoms/ArrowIcon'
import useSpotlight from '../../hooks/useSpotlight'

const FACTS = [
  { label: 'Scope', value: '2–3 branches, one intake workflow' },
  { label: 'Duration', value: '1–2 weeks to prepare, 6–8 weeks live' },
  { label: 'Volume', value: '150–300 assisted requests' },
  { label: 'Integration', value: 'The handoff your institution approves' },
]

const PHASES = [
  {
    when: 'Weeks 1–2 · Prepare',
    title: 'Map, measure, train',
    body: 'Map one intake workflow and every field it needs. Clock today’s manual time and errors. Approve notices and data flows. Train frontline staff.',
  },
  {
    when: 'Weeks 3–10 · Live pilot',
    title: 'Assisted, supervised, measured',
    body: 'Staff run assisted intake in 2–3 branches. Weekly review of completion, accuracy, AI field quality and customer understanding.',
  },
  {
    when: 'Week 11 · Decide',
    title: 'Continue, revise, or stop',
    body: 'A joint written decision based on evidence, with unresolved risks named, not buried. No expansion to other workflows until this one passes.',
  },
]

export default function PilotSection() {
  const { ref: spotRef, cardProps } = useSpotlight(PHASES.length)

  return (
    <>
      <section id="pilot">
        <div className="wrap">
          <h2>A small, measured pilot, not a big-bang rollout.</h2>
          <p className="lede" style={{ maxWidth: 780 }}>We start with banks, using the laptops and tablets their branches already have. We measure today’s manual process first, then prove whether Assista improves it.</p>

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
          <h2>Three phases. One decision at the end.</h2>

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
