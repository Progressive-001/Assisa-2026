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
// organised. Every claim here is something the working demo already does — see docs/ZAAPI_READING.md.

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
        crumbs={[{ label: 'Products' }, { label: 'Assisa Agent', to: ASSISA_AGENT.to }, { label: 'The conversation' }]}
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
        kicker="Provenance"
        title="Every value says where it came from."
        lede="This is the part a bank's reviewer needs and a chat tool cannot give: for each field, whether the customer said it, Assisa understood it, or staff entered it."
      >
        <Features columns={3} items={PROVENANCE} />
        {/* A note on the three cards, so it sits under them in one measure. `.ps-sub` is a
            two-column kicker-and-caption block: reusing it here left the kicker stranded at the
            far left and pushed the paragraph under the third column, where it read as part of
            that card. */}
        <div className="note-below rv">
          <span className="ps-kicker">Why it matters</span>
          <p>
            A filled form that cannot be traced is a liability. A filled form where every line can be
            pointed back to a sentence is evidence — and it is what makes staff review a minute, not
            a re-interview.
          </p>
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
        next={{ title: 'Filing & tracking', desc: 'What happens after the customer confirms.', to: `${ASSISA_AGENT.to}/filing` }}
        title="See it with your own form."
        desc="Bring one intake form and we will show it being filled by talking."
      />
    </>
  )
}
