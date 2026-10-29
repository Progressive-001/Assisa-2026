import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import CardGrid, { type Card } from '../molecules/CardGrid'
import SectionHead from '../molecules/SectionHead'

// The short version of "How it works" for the home page. The full five steps live on /product#how.
const STEPS: Card[] = [
  {
    key: 'speak',
    label: 'Step 1 · Speak',
    title: 'The customer explains, in their own words',
    body: 'By voice, by text, or with a staff member beside them. No form, no jargon.',
  },
  {
    key: 'fill',
    label: 'Step 2 · Assista fills',
    title: 'Assista fills your form',
    body: 'It pulls out the details your process needs and asks only for what is missing. Staff check every field.',
  },
  {
    key: 'confirm',
    label: 'Step 3 · Confirm & send',
    title: 'The customer confirms, then it is sent',
    body: 'Read back in plain language, then sent into the system you already use, with your own reference number.',
    highlight: true,
  },
]

export default function HowSummary() {
  return (
    <section id="how">
      <div className="wrap">
        <SectionHead
          title="How it works, in 3 steps."
          lede="The customer talks. Assista fills the form. The customer confirms. Your process stays exactly as it is."
        />
        <CardGrid columns={3} items={STEPS} />
        <Link className="more-link" to="/product#how">See all five steps, and what Assista never does <ArrowIcon /></Link>
      </div>
    </section>
  )
}
