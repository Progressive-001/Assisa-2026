import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import Features, { Points, type Feature } from '../molecules/Features'
import PageEnd from '../molecules/PageEnd'
import PageHero from '../molecules/PageHero'
import PageSection from '../molecules/PageSection'
import FlowVisual from '../organisms/visuals/FlowVisual'
import { TRY_DEMO_URL } from '../../app/config'
import { ASSISA_AGENT } from '../../data/products'
import { usePageTitle } from '../../app/router'

// One capability, one page: the conversation. Written so a buyer who already knows their problem
// ("our customers can't fill in the form") can find the page for it, as Zaapi's product pages are
// organised. Every claim here is something the working demo already does: see docs/ZAAPI_READING.md.

const PROVENANCE: Feature[] = [
  {
    key: 'said',
    icon: 'wave',
    label: 'Given',
    title: 'The customer gave it.',
    body: 'Filled in from what the customer said or typed, and read back to them before it counts.',
  },
  {
    key: 'understood',
    icon: 'check',
    label: 'Corrected',
    title: 'The customer corrected it.',
    body: 'Staff can see which boxes the customer changed before they confirmed.',
  },
  {
    key: 'staff',
    icon: 'console',
    label: 'Entered',
    title: 'Staff entered it.',
    body: 'Typed in by a member of staff, and always shown as staff input.',
  },
]

const REFUSALS = [
  'It always refuses a PIN, an OTP, a password or a card security code.',
  'It takes a BVN or NIN only when the bank’s form has that box: typed by default, masked, never sent to the AI or the cloud voice, and read back as “ending 1234”. The customer can give it to staff instead.',
  'It never decides validity, a refund, eligibility or an identity result. That stays with the institution.',
  'It never guesses a missing detail. It asks, or it leaves the field for staff.',
  'The conversation is not kept. Staff see the filled form, not the words behind it.',
]

export default function ConversationScreen() {
  usePageTitle('The conversation · Assisa')

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Products' }, { label: 'Assisa Agent', to: ASSISA_AGENT.to }, { label: 'The conversation' }]}
        title={<>A customer talks. <em>A form gets filled.</em></>}
        lede="Assisa turns what someone says in their own words into the institution's own form. One question at a time, read back before it counts, and staff can see who gave each value."
        actions={
          <>
            <a className="btn btn-primary btn-lg" href={TRY_DEMO_URL}>Try it yourself <ArrowIcon /></a>
            <Link className="btn btn-ghost btn-lg" to="/contact">Plan a trial</Link>
          </>
        }
        note="The demo runs on made-up details only. The conversation is not kept."
        visual={<FlowVisual />}
      />

      <PageSection
        kicker="Provenance"
        title="Every value says where it came from."
        lede="This is the part a bank's reviewer needs and a chat tool cannot give: for each box, whether the customer gave it or staff entered it, which boxes the customer corrected, and when they confirmed."
      >
        <Features columns={3} items={PROVENANCE} />
        <div className="ps-sub rv">
          <div className="ps-sub-head">
            <span className="ps-kicker">Why it matters</span>
            <p>
              A filled form that cannot be traced is a liability. A filled form that shows who gave each
              value, what the customer corrected and when they confirmed is evidence, and it is what
              makes staff review a minute, not a re-interview.
            </p>
          </div>
        </div>
      </PageSection>

      <PageSection
        kicker="Boundaries"
        title="What the conversation will never do."
        lede="These are not settings. They are the product."
      >
        <Features
          columns={2}
          items={[
            {
              key: 'refuse',
              icon: 'shield',
              label: 'Fixed',
              title: 'Five rules it keeps.',
              body: 'Held in code, and checked in the test suite, so a later feature cannot quietly undo them.',
              children: <Points items={REFUSALS} />,
            },
            {
              key: 'access',
              icon: 'wave',
              label: 'Access first',
              title: 'Built for people who find forms hard.',
              body: 'Elderly customers, low literacy, disabilities, unfamiliar language. Speaking is not a convenience feature here; it is the point.',
              children: (
                <Points
                  items={[
                    'Voice, text or touch: switch mid-way without starting again',
                    'Hands-free listening: no tap to talk, and the customer can interrupt Assisa',
                    'Declining voice is never penalised',
                    'English first; other languages only after native-speaker testing',
                  ]}
                />
              ),
            },
          ]}
        />
      </PageSection>

      <PageEnd
        next={{ title: 'Filing & tracking', desc: 'What happens after the customer confirms.', to: `${ASSISA_AGENT.to}/filing` }}
        title="See it with your own form."
        desc="Bring one intake form and we will show it being filled by talking."
      />
    </>
  )
}
