import { useState, type ReactNode } from 'react'
import StackedDeck from '../molecules/StackedDeck'

type Problem = {
  id: string
  label: string
  title: string
  body: string
  detail: ReactNode
}

const PROBLEMS: Problem[] = [
  {
    id: 'who',
    label: 'Who struggles',
    title: 'People the form excludes',
    body: 'The form assumes everyone can read, write and navigate the formal language of institutional forms. Many customers can’t.',
    detail: (
      <ul className="pc-chips">
        <li>Elderly customers</li>
        <li>Low literacy</li>
        <li>Difficulty writing</li>
        <li>Visual disabilities</li>
        <li>Physical disabilities</li>
        <li>Uneasy with formal language</li>
      </ul>
    ),
  },
  {
    id: 'cost',
    label: 'What it costs',
    title: 'Time, errors, rework',
    body: 'Staff end up hand-completing paperwork instead of resolving the issue.',
    detail: (
      <ul className="pc-list">
        <li>Longer service times</li>
        <li>Stressed customers</li>
        <li>Incomplete forms</li>
        <li>Data-entry errors</li>
      </ul>
    ),
  },
  {
    id: 'shift',
    label: 'The shift',
    title: 'Don’t train the customer. Remove the form.',
    body: '',
    detail: (
      <ol className="pc-flow">
        <li><b>The institution</b><span>keeps control of what information it requires.</span></li>
        <li><b>The customer</b><span>simply explains what they need, in their own words.</span></li>
        <li><b>Assista</b><span>translates between the two, and proves what was confirmed.</span></li>
      </ol>
    ),
  },
]

export default function ProblemSection() {
  const [active, setActive] = useState(0)

  return (
    <section id="problem">
      <div className="wrap">
        <h2>Forms stop people getting help.</h2>
        <p className="lede" style={{ maxWidth: 760 }}>
          A customer may know exactly what they need, <i>“₦50,000 was deducted from my account and I did not authorise it”</i>,
          and still be handed a form asking for categories, dates, reference numbers and formal descriptions before anyone can help.
        </p>

        <StackedDeck
          autoplay={6000}
          label="The problem"
          className="deck-premium deck-problem"
          active={active}
          onChange={setActive}
          items={PROBLEMS.map((item) => ({
            id: item.id,
            label: item.label,
            content: (
              <article className="pc">
                <div className="pc-label">{item.label}</div>
                <h3>{item.title}</h3>
                {item.body && <p>{item.body}</p>}
                <div className="pc-detail">{item.detail}</div>
              </article>
            ),
          }))}
        />
      </div>
    </section>
  )
}
