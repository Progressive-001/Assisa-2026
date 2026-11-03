import type { CSSProperties } from 'react'
import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import SectionHead from '../molecules/SectionHead'
import useSpotlight from '../../lib/hooks/useSpotlight'

// The short version of "How it works" for the home page. The full five steps live on /product#how.
// Each step has its own colour of light: lime (the customer speaks), amber (Assisa fills), teal (confirmed).
const STEPS = [
  {
    key: 'speak',
    n: '01',
    label: 'Speak',
    title: 'The customer explains, in their own words',
    body: 'By voice, by text, or with a staff member beside them. No form, no jargon.',
    accent: '228, 242, 34',
  },
  {
    key: 'fill',
    n: '02',
    label: 'Assisa fills',
    title: 'Assisa fills your form',
    body: 'It picks out the details your process needs and asks only for what is missing. Staff check every field.',
    accent: '232, 161, 58',
  },
  {
    key: 'confirm',
    n: '03',
    label: 'Confirm & hand off',
    title: 'The customer confirms. Your team takes over.',
    body: 'An authorised staff member, or an approved integration, submits it through your existing process.',
    accent: '2, 184, 204',
  },
]

export default function HowSummary() {
  const { ref, cardProps } = useSpotlight(STEPS.length)

  return (
    <section id="how">
      <div className="wrap">
        <SectionHead
          title="How it works, in 3 steps."
          lede="The customer talks. Assisa fills the form. The customer confirms. Your process stays exactly as it is."
        />
        <div ref={ref}>
          <ol className="steps spot">
            {STEPS.map((step, index) => (
              <li key={step.key} className="mode mode-dark step-card" style={{ '--accent': step.accent } as CSSProperties} {...cardProps(index)}>
                <div className="step-visual" aria-hidden="true">
                  <span className="step-shape" />
                  <span className="step-shape is-back" />
                  <span className="step-num">{step.n}</span>
                </div>
                <div className="pc-label">Step {index + 1} · {step.label}</div>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
        <Link className="more-link" to="/product#how">See all five steps, and what Assisa never does <ArrowIcon /></Link>
      </div>
    </section>
  )
}
