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
    label: 'Who it’s for',
    title: 'Every customer',
    body: 'Anyone would rather say what they need than work out a form. For some customers, it is the difference between getting help and giving up.',
    detail: (
      <ul className="pc-chips">
        <li>Busy customers</li>
        <li>First-time customers</li>
        <li>People who’d rather talk</li>
        <li>Elderly customers</li>
        <li>Low literacy or difficulty writing</li>
        <li>Visual or physical disabilities</li>
      </ul>
    ),
  },
  {
    id: 'cost',
    label: 'What it costs',
    title: 'Time, errors, rework',
    body: 'Staff fill in paperwork instead of solving the problem.',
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
    title: 'Keep the form. Make it easy to fill.',
    body: '',
    detail: (
      <ol className="pc-flow">
        <li><b>The institution</b><span>decides what information it needs.</span></li>
        <li><b>The customer</b><span>explains in their own words.</span></li>
        <li><b>Assisa Agent</b><span>connects the two, and records what was confirmed.</span></li>
      </ol>
    ),
  },
]

export default function ProblemSection() {
  const [active, setActive] = useState(0)

  return (
    <section id="problem">
      <div className="wrap">
        <h2>Filling in a form shouldn’t be the hard part.</h2>
        <p className="lede" style={{ maxWidth: 760 }}>
          The customer knows what happened: <i>“₦50,000 left my account and I didn’t authorise it.”</i> The form still wants categories and codes first.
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
