import ArrowIcon from '../components/atoms/ArrowIcon'
import Link from '../components/atoms/Link'
import CardGrid, { type Card } from '../components/molecules/CardGrid'
import PageEnd from '../components/molecules/PageEnd'
import PageHero from '../components/molecules/PageHero'
import SectionHead from '../components/molecules/SectionHead'
import FaqSection from '../components/organisms/FaqSection'
import PilotSection from '../components/organisms/PilotSection'
import { FAQS } from '../data/landingContent'
import { usePageTitle } from '../router'

const List = ({ items }: { items: string[] }) => <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>

const EXCHANGE: Card[] = [
  {
    key: 'need',
    label: 'From your side',
    title: 'A small, named team',
    tone: 'list',
    children: (
      <List
        items={[
          'An executive sponsor who owns the decision',
          'Compliance, privacy and security reviewers to approve notices and data flows',
          '2–3 branches and a small group of frontline staff',
          '30 minutes a week for the live-pilot review',
        ]}
      />
    ),
  },
  {
    key: 'get',
    label: 'What you get',
    title: 'Evidence to decide on',
    tone: 'list',
    highlight: true,
    children: (
      <List
        items={[
          'A measured baseline of your current process: time and errors',
          'One type of request, configured for your rules and fields',
          'Weekly results on completion, accuracy and customer understanding',
          'A written decision report, with open risks named',
        ]}
      />
    ),
  },
]

export default function PilotScreen() {
  usePageTitle('Pilot programme · Assista')

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Pilot programme' }]}
        status="First pilot"
        title={<>Prove it in your branches <em>before you commit.</em></>}
        lede="No big launch and no new hardware. We start with one type of request in 2–3 branches, on the laptops and tablets they already have. We time your current process first, so you can see exactly what Assista improves."
        actions={
          <>
            <Link className="btn btn-primary" to="/contact">Book a pilot session <ArrowIcon /></Link>
            <Link className="btn btn-ghost" to="#pilot-plan">See the timeline</Link>
          </>
        }
      />

      <PilotSection />

      <section>
        <div className="wrap">
          <SectionHead title="What you give and get." lede="A pilot asks for a few hours of your team’s time a week, and gives you evidence instead of promises." />
          <CardGrid columns={2} items={EXCHANGE} />
        </div>
      </section>

      <FaqSection items={FAQS.filter((item) => item.group === 'pilot')} title="Pilot questions." lede="What institutions usually ask before agreeing to a pilot." more />

      <PageEnd
        next={{ title: 'Company', desc: 'Who we are and where we are going.', to: '/company' }}
        title="Ready to start?"
        desc="In one session we agree the request, the branches, and what success must prove."
      />
    </>
  )
}
