import type { CSSProperties } from 'react'
import useInView from '../../lib/hooks/useInView'
import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import SectionHead from '../molecules/SectionHead'

// The short version of the pilot for the home page, in plain words. The full facts, timeline and
// targets live on /pilot (the same numbers: 2–3 branches, one request, about 11 weeks, the three
// targets in landingContent's METRICS).

const FACTS = ['2–3 branches', '1 kind of request', 'About 11 weeks', 'No new equipment']

const STEPS = [
  {
    key: 'prep',
    when: 'Weeks 1–2',
    title: 'We get ready',
    text: 'Together we pick one kind of request, time how long it takes today, and train the staff in 2–3 branches.',
  },
  {
    key: 'live',
    when: 'Weeks 3–10',
    title: 'Real customers use it',
    text: 'Staff help real customers with it, on the laptops and tablets they already have. Each week we look at the numbers together.',
  },
  {
    key: 'decide',
    when: 'Week 11',
    title: 'You decide',
    text: 'Based on the results: use it in more branches, change it, or stop.',
  },
]

// The pilot's targets (METRICS: >90%, <1%, ≥30%), said the way anyone would say them.
const GOALS = [
  { pre: 'More than', big: '9 in 10', text: 'customers finish their request in one go, without starting over.' },
  { pre: 'Fewer than', big: '1 in 100', text: 'requests reach staff with a wrong account number, amount or other key detail.' },
  { pre: 'At least', big: '30%', text: 'less staff time spent on each request.' },
]

export default function PilotTeaser() {
  // The line between the steps draws itself once the card is on screen.
  const [ref, inView] = useInView<HTMLDivElement>(0.3)

  return (
    <section id="pilot">
      <div className="wrap">
        <SectionHead
          title="Try Assisa Agent in a few branches first."
          lede="In about 11 weeks, you see whether it beats the way you work today. Then you decide."
        />

        <div ref={ref} className={`tile pt${inView ? ' is-in' : ''}`}>
          <div className="pt-part">
            <div className="pt-head">
              <div className="pc-label">How a pilot works</div>
              <ul className="pt-facts" aria-label="The pilot in short">
                {FACTS.map((fact) => <li key={fact}>{fact}</li>)}
              </ul>
            </div>
            <ol className="pt-steps">
              {STEPS.map((step, i) => (
                <li key={step.key} className={`pt-step pt-${step.key}`} style={{ '--i': i } as CSSProperties}>
                  <span className="pt-dot" aria-hidden="true">{i + 1}</span>
                  <span className="pt-when">{step.when}</span>
                  <b>{step.title}</b>
                  <p>{step.text}</p>
                </li>
              ))}
            </ol>
          </div>

          <div className="pt-part pt-goals">
            <div className="pt-head">
              <div className="pc-label">What success looks like</div>
              <span className="targets-tag">Goals, not results yet</span>
            </div>
            <ul>
              {GOALS.map((goal) => (
                <li key={goal.big}>
                  <span className="pt-pre">{goal.pre}</span>
                  <b>{goal.big}</b>
                  <p>{goal.text}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-foot">
            <p className="pt-promise">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v5c0 4.4 3 8.3 7 9.5 4-1.2 7-5.1 7-9.5V6l-7-3z" /><path d="m9 12 2 2 4-4" /></svg>
              <span>If it isn’t better than the way you work today, <strong>we change it or stop.</strong></span>
            </p>
            <div className="pt-actions">
              <Link className="pt-link" to="/pilot">See the full pilot plan <ArrowIcon /></Link>
              <Link className="btn btn-primary" to="/contact">Discuss a pilot <ArrowIcon /></Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
