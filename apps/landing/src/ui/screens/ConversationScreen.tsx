import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import Features, { Points, type Feature } from '../molecules/Features'
import PageEnd from '../molecules/PageEnd'
import PageHero from '../molecules/PageHero'
import PageSection from '../molecules/PageSection'
import Steps, { type StepItem } from '../molecules/Steps'
import FlowVisual from '../organisms/visuals/FlowVisual'
import { TRY_DEMO_URL } from '../../app/config'
import { usePageTitle } from '../../app/router'

// One capability, one page: the conversation. Written so a buyer who already knows their problem
// ("our customers can't fill in the form") can find the page for it, as Zaapi's product pages are
// organised. Every claim here is something the working demo already does — see docs/ZAAPI_READING.md.

const TURNS: StepItem[] = [
  {
    key: 'explain',
    when: 'The customer explains',
    title: 'In their own words, not the form’s.',
    body: 'They speak or type, in English or Nigerian Pidgin, at a branch station or a desk tablet. Nothing has to be phrased the way the form phrases it.',
  },
  {
    key: 'listen',
    when: 'Assisa listens',
    title: 'It fills what it heard.',
    body: 'Each detail goes into the institution’s own field as it is said, and the customer watches the form fill in beside the conversation.',
  },
  {
    key: 'ask',
    when: 'One question at a time',
    title: 'It asks only for what is missing.',
    body: 'A plain question, then wait. No form-length interrogation, no re-asking what has been given, and nothing invented to fill a gap.',
  },
  {
    key: 'readback',
    when: 'Read-back',
    title: 'The customer hears it all back.',
    body: 'Every answer is read out in their own terms. They can change anything, at any point, before anything moves on.',
  },
  {
    key: 'confirm',
    when: 'Confirmation',
    title: 'Nothing moves without a yes.',
    body: 'Assisa never submits on its own. The customer confirms, then a staff member reviews the same form with the source of every value.',
  },
]

const PROVENANCE: Feature[] = [
  {
    key: 'said',
    icon: 'wave',
    label: 'Said',
    title: 'The customer said it.',
    body: 'Quoted from the conversation, so anyone reviewing can see the exact words behind a value.',
  },
  {
    key: 'understood',
    icon: 'check',
    label: 'Understood',
    title: 'Assisa understood it.',
    body: 'Inferred from what was said. Marked as inference, never presented as a fact the customer stated.',
  },
  {
    key: 'staff',
    icon: 'console',
    label: 'Entered',
    title: 'Staff entered it.',
    body: 'Corrected or supplied by a person. Always visible as human input, with who entered it and when.',
  },
]

const REFUSALS = [
  'It never asks for a PIN, password, OTP, BVN or NIN. Those do not belong in a conversation.',
  'It never decides validity, a refund, eligibility or an identity result. That stays with the institution.',
  'It never guesses a missing detail. It asks, or it leaves the field for staff.',
  'Raw audio is not kept by default.',
]

export default function ConversationScreen() {
  usePageTitle('The conversation · Assisa')

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Product', to: '/product' }, { label: 'The conversation' }]}
        title={<>A customer talks. <em>A form gets filled.</em></>}
        lede="Assisa turns what someone says in their own words into the institution's own form — one question at a time, read back before it counts, with the source of every value kept."
        actions={
          <>
            <a className="btn btn-primary btn-lg" href={TRY_DEMO_URL}>Try it yourself <ArrowIcon /></a>
            <Link className="btn btn-ghost btn-lg" to="/contact">Plan a trial</Link>
          </>
        }
        note="The demo runs on made-up details only. Nothing you type there is kept."
        visual={<FlowVisual />}
      />

      <PageSection
        kicker="How a turn works"
        title="Five turns, then a confirmation."
        lede="Not a chatbot in front of a form. A conversation that has the form underneath it, so nobody has to translate themselves into paperwork."
      >
        <Steps items={TURNS} label="How a conversation works" />
      </PageSection>

      <PageSection
        kicker="Provenance"
        title="Every value says where it came from."
        lede="This is the part a bank's reviewer needs and a chat tool cannot give: for each field, whether the customer said it, Assisa understood it, or staff entered it."
      >
        <Features columns={3} items={PROVENANCE} />
        <div className="ps-sub rv">
          <div className="ps-sub-head">
            <span className="ps-kicker">Why it matters</span>
            <p>
              A filled form that cannot be traced is a liability. A filled form where every line can be
              pointed back to a sentence is evidence — and it is what makes staff review a minute, not
              a re-interview.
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
              title: 'Four things it refuses.',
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
                    'Voice, text or touch — switch mid-way without starting again',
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
        next={{ title: 'Filing & tracking', desc: 'What happens after the customer confirms.', to: '/product/filing' }}
        title="See it with your own form."
        desc="Bring one intake form and we will show it being filled by talking."
      />
    </>
  )
}
