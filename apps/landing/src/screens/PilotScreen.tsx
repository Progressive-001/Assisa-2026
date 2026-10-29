import ArrowIcon from '../components/atoms/ArrowIcon'
import PageHero from '../components/molecules/PageHero'
import ContactSection from '../components/organisms/ContactSection'
import FaqSection from '../components/organisms/FaqSection'
import PilotSection from '../components/organisms/PilotSection'
import { FAQS } from '../data/landingContent'
import { usePageTitle } from '../router'
import { useToast } from '../toast'

const NEED = [
  'An executive sponsor who owns the decision',
  'Compliance, privacy and security reviewers to approve notices and data flows',
  '2–3 branches and a small group of frontline staff',
  '30 minutes a week for the live-pilot review',
]

const GET = [
  'A measured baseline of your current process: time and errors',
  'One type of request, configured for your rules and fields',
  'Weekly results on completion, accuracy and customer understanding',
  'A written decision report, with open risks named',
]

export default function PilotScreen() {
  usePageTitle('Pilot programme · Assista')
  const showToast = useToast()

  return (
    <>
      <PageHero
        kicker="Pilot programme · Banks first"
        title={<>Prove it in your branches <em>before you commit.</em></>}
        lede="No big launch and no new hardware. We start with one type of request in 2–3 branches, on the laptops and tablets they already have. We time your current process first, so you can see exactly what Assista improves."
        actions={<a className="btn btn-primary" href="#pilot-contact">Book a pilot session <ArrowIcon /></a>}
      />

      <PilotSection intro={false} />

      <section>
        <div className="wrap">
          <h2>What it takes, and what you get.</h2>
          <div className="grid-2">
            <article className="mode mode-dark sec-list">
              <div className="pc-label">From your side</div>
              <h3>A small, named team</h3>
              <ul>{NEED.map((item) => <li key={item}>{item}</li>)}</ul>
            </article>
            <article className="mode mode-dark sec-list is-get">
              <div className="pc-label">What you get</div>
              <h3>Evidence to decide on</h3>
              <ul>{GET.map((item) => <li key={item}>{item}</li>)}</ul>
            </article>
          </div>
        </div>
      </section>

      <FaqSection items={FAQS} title="Pilot questions." />
      <ContactSection showToast={showToast} />
    </>
  )
}
