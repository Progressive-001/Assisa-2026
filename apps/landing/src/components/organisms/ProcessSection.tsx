import { useState } from 'react'
import { STEPS } from '../../data/landingContent'
import StackedDeck from '../molecules/StackedDeck'

export default function ProcessSection() {
  const [step, setStep] = useState(0)

  return (
    <section id="how">
      <div className="wrap">
        <h2>One complaint. Five guided steps.</h2>
        <p className="lede" style={{ maxWidth: 740 }}>What happens at each step, and what Assista deliberately does <i>not</i> do.</p>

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
