import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import Compare, { type CompareSide } from '../molecules/Compare'
import PageEnd from '../molecules/PageEnd'
import PageHero from '../molecules/PageHero'
import PageSection from '../molecules/PageSection'
import { FaqList } from '../organisms/FaqSection'
import PilotSection from '../organisms/PilotSection'
import TimelineVisual from '../organisms/visuals/TimelineVisual'
import { FAQS } from '../../data/landingContent'

const GIVE: CompareSide = {
  label: 'From your side',
  title: 'A small, named team',
  tone: 'yes',
  items: [
    'An executive sponsor who owns the decision',
    'Compliance, privacy and security reviewers to approve notices and data flows',
    '2–3 branches and a small group of frontline staff',
    'About 30 minutes a week of a manager’s time, for the weekly review while the pilot is live',
  ],
}

const GET: CompareSide = {
  label: 'What you get',
  title: 'Evidence to decide on',
  tone: 'yes',
  items: [
    'A measured baseline of your current process: time and errors',
    'One type of request, configured for your rules and fields',
    'Weekly results on completion, accuracy and customer understanding',
    'A written decision report, with open risks named',
  ],
}

export default function PilotScreen() {
  return (
    <>
      <PageHero
        crumbs={[{ label: 'Pilot programme' }]}
        status="First pilot"
        title={<>Prove it in your branches <em>before you commit.</em></>}
        lede="No big launch and no new hardware. We start with one type of request in 2–3 branches, on the laptops and tablets they already have. We time your current process first, so you can see exactly what Assisa Agent improves."
        actions={
          <>
            <Link className="btn btn-primary btn-lg" to="/contact">Discuss a pilot <ArrowIcon /></Link>
            <Link className="btn btn-ghost btn-lg" to="#pilot-plan">See the timeline</Link>
          </>
        }
        visual={<TimelineVisual />}
      />

      <PilotSection />

      <PageSection kicker="The exchange" title="What you give and get." lede="A pilot asks for about 30 minutes a week of a manager’s time once it is live, plus approvals and staff training up front. It gives you evidence instead of promises.">
        <Compare left={GIVE} right={GET} glyph="swap" />
      </PageSection>

      <PageSection id="faq" kicker="FAQ" title="Pilot questions." lede="What institutions usually ask before agreeing to a pilot.">
        <div className="faq-wide rv">
          <FaqList items={FAQS.filter((item) => item.group === 'pilot')} id="pilot-faq" />
          <Link className="more-link" to="/faq">See all questions <ArrowIcon /></Link>
        </div>
      </PageSection>

      <PageEnd
        next={{ title: 'Company', desc: 'Who we are and where we are going.', to: '/company' }}
        title="Ready to start?"
        desc="In one session we agree the request, the branches, and what success must prove."
      />
    </>
  )
}
