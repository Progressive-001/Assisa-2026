import { useState } from 'react'
import { STEPS } from '../../data/landingContent'
import SectionHead from '../molecules/SectionHead'
import StackedDeck from '../molecules/StackedDeck'

/** The full five steps, on the Product page. The home page shows the short version (HowSummary). */
export default function ProcessSection() {
  const [step, setStep] = useState(0)

  return (
    <section id="how">
      <div className="wrap">
        <SectionHead
          title="How it works, in 5 steps."
          lede={<>Follow one real example, a customer reporting a debit they don’t recognise. Each step also shows what Assista will <i>never</i> do.</>}
        />

        <StackedDeck
          autoplay={7000}
          label="How Assista works"
          className="deck-premium deck-steps"
          active={step}
          onChange={setStep}
          items={STEPS.map((item, index) => ({
            id: item.n,
            label: `Step ${index + 1}: ${item.tab}`,
            content: (
              <article className="pc">
                <div className="pc-label">Step {index + 1} · {item.tab}</div>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
                <div className="pc-detail">
                  <div className="pc-never">
                    <span>Assista never</span>
                    <p>{item.never}</p>
                  </div>
                </div>
              </article>
            ),
          }))}
        />
      </div>
    </section>
  )
}
