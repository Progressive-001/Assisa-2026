import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import Compare, { type CompareSide } from '../molecules/Compare'
import Features, { Points, type Feature } from '../molecules/Features'
import PageEnd from '../molecules/PageEnd'
import PageHero from '../molecules/PageHero'
import PageSection from '../molecules/PageSection'
import Spectrum, { type SpectrumStop } from '../molecules/Spectrum'
import StatusFlow from '../molecules/StatusFlow'
import { TRY_DEMO_URL } from '../../app/config'
import { usePageTitle } from '../../app/router'

// The other half of the job: the confirmed request has to reach the institution's process, and the
// customer has to be told the truth about what happened to it. Modelled on Zaapi's capability pages
// (see docs/ZAAPI_READING.md); the content is the PRD's, not theirs.

const ROUTES: SpectrumStop[] = [
  {
    key: 'print',
    tag: 'Option 1 · No integration',
    title: 'Printable form',
    body: 'Assisa fills your own form, ready to print. The customer signs by hand and it joins your paper process. It shows as Submitted only once staff record your reference.',
  },
  {
    key: 'staff',
    tag: 'Option 2 · No integration',
    title: 'Staff-mediated handoff',
    body: 'Staff review the confirmed request and key it into the system you already run. Nothing leaves your control, and no integration is built.',
  },
  {
    key: 'export',
    tag: 'Option 3 · File',
    title: 'Approved secure export',
    body: 'A structured file in the format, encryption, transfer channel and deletion procedure your institution approves in writing.',
  },
  {
    key: 'api',
    tag: 'Option 4 · Direct',
    title: 'Authorised API',
    body: 'A direct connection, only after your team grants access, validates the integration and approves the environment.',
  },
]

const TRACKING: Feature[] = [
  {
    key: 'honest',
    icon: 'flag',
    label: 'Status',
    title: 'Submitted means acknowledged.',
    body: 'A request is shown as Submitted only after your system says it received it. Otherwise it stays Pending. Never guessed, never assumed.',
  },
  {
    key: 'ref',
    icon: 'check',
    label: 'References',
    title: 'References come from your system.',
    body: 'Assisa never invents a reference number. If your system has not issued one, the customer sees that none exists yet.',
  },
  {
    key: 'dup',
    icon: 'bolt',
    label: 'Failure',
    title: 'Fails safely, never twice.',
    body: 'If the network or your system is unavailable, the request shows as not sent, and a duplicate cannot be created by retrying.',
  },
]

const BEFORE: CompareSide = {
  label: 'The paper form',
  title: 'Today, at the desk',
  tone: 'no',
  items: [
    'The customer is sent to a queue to find out what the form wanted',
    'The same details are given twice: once aloud, once on paper',
    'Illegible handwriting and missing fields come back later',
    'A misplaced form means starting the whole complaint again',
    'Nobody can say where the request is, so the customer returns to ask',
  ],
}

const AFTER: CompareSide = {
  label: 'With Assisa',
  title: 'One conversation, one confirmed form',
  tone: 'yes',
  items: [
    'The form is filled as the customer speaks, at the point of contact',
    'Each value is traceable to a sentence or to the staff member who entered it',
    'Missing details are asked for once, in plain language, at the time',
    'The request is filed once, through the route your institution approved',
    'Status and reference are the institution’s own, and the customer is told exactly that',
  ],
}

export default function FilingScreen() {
  usePageTitle('Filing & tracking · Assisa')

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Product', to: '/product' }, { label: 'Filing & tracking' }]}
        title={<>A confirmed form is only half the job. <em>The other half is filing it.</em></>}
        lede="Assisa does not replace your core system and does not pretend to. It hands the confirmed request over through one route your institution approves, then tells the customer the truth about what your system did with it."
        actions={
          <>
            <Link className="btn btn-primary btn-lg" to="/contact">Plan a trial <ArrowIcon /></Link>
            <a className="btn btn-ghost btn-lg" href={TRY_DEMO_URL}>Try the demo</a>
          </>
        }
      />

      <PageSection
        kicker="Four routes"
        title="Choose the level of integration you approve."
        lede="No core-system replacement. Before the pilot, your institution picks one approved way for confirmed requests to reach your system."
      >
        <Spectrum items={ROUTES} from="No integration needed" to="Direct connection" />
      </PageSection>

      <PageSection
        kicker="Honest status"
        title="What the customer is told, and when."
        lede="A request moves only when something real happens to it. No optimistic labels, no invented progress."
      >
        <StatusFlow />
        <Features columns={3} items={TRACKING} />
      </PageSection>

      <PageSection
        kicker="The alternative"
        title="What this replaces."
        lede="The comparison that matters is not another vendor. It is the desk, the queue and the paper form."
      >
        <Compare left={BEFORE} right={AFTER} glyph="swap" />
      </PageSection>

      <PageSection
        kicker="For the pilot"
        title="What filing looks like in week one."
        lede="Nothing is switched on in your systems until your team says so."
      >
        <Features
          columns={2}
          items={[
            {
              key: 'week1',
              icon: 'steps',
              label: 'Set-up',
              title: 'One request type, one route.',
              body: 'A single complaint workflow, configured to your rules and fields, filing through Option 1 or 2 — print or staff-mediated — so no integration is needed to start.',
              children: (
                <Points
                  items={[
                    'Your form, your fields, your rules',
                    'No new hardware: existing laptops, desktops and tablets',
                    'Nothing written to your systems without your approval',
                  ]}
                />
              ),
            },
            {
              key: 'safe',
              icon: 'shield',
              label: 'Safeguards',
              title: 'Secure, separated, reversible.',
              body: 'Encrypted, role-based, separated by organisation and branch. Security and privacy pages set out exactly what Assisa may do with customer data, and what it never touches.',
              children: (
                <Points
                  items={[
                    'BVN and NIN never pass through the AI conversation',
                    'Raw audio is not kept by default',
                    'The pilot stops cleanly; your systems are untouched',
                  ]}
                />
              ),
            },
          ]}
        />
      </PageSection>

      <PageEnd
        next={{ title: 'Security', desc: 'What Assisa may do with customer data, and what it never touches.', to: '/security' }}
        title="Bring one form and one route."
        desc="We will show the whole path: the conversation, the confirmation, and the filing."
      />
    </>
  )
}
