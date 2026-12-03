import ArrowIcon from '../atoms/ArrowIcon'
import BeingBuilt from '../atoms/BeingBuilt'
import Link from '../atoms/Link'
import Compare, { type CompareSide } from '../molecules/Compare'
import Features, { Points, type Feature } from '../molecules/Features'
import PageEnd from '../molecules/PageEnd'
import PageHero from '../molecules/PageHero'
import PageSection from '../molecules/PageSection'
import Spectrum, { type SpectrumStop } from '../molecules/Spectrum'
import StatusFlow from '../molecules/StatusFlow'
import ModesSection from '../organisms/ModesSection'
import StepScroller from '../organisms/StepScroller'
import FlowVisual from '../organisms/visuals/FlowVisual'
import { TRY_DEMO_URL } from '../../app/config'

// The one page for the product. It holds what used to be three: the product itself, "The conversation"
// (kept: who gave each value) and "Filing & tracking" (kept: the before and after, and the routes).
// Every claim here is something the working demo already does, except what carries the
// "Being built for the pilot" mark: the manager dashboard, connecting to a bank's own systems, and the security controls.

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
  label: 'With Assisa Agent',
  title: 'One conversation, one confirmed form',
  tone: 'yes',
  items: [
    'The form is filled as the customer speaks, at the point of contact',
    'Staff can see who gave each value: the customer, or the staff member who entered it',
    'Missing details are asked for once, in plain language, at the time',
    'The request is filed once, through the route your institution approved',
    'Status and reference are the institution’s own, and the customer is told exactly that',
  ],
}

const HANDOFFS: SpectrumStop[] = [
  {
    key: 'print',
    tag: 'Option 1 · No integration',
    title: 'Printable form',
    body: 'Assisa Agent fills your own form, ready to print. The customer signs it by hand and it joins your paper process. It shows as Submitted only once staff record your reference.',
  },
  {
    key: 'staff',
    tag: 'Option 2 · No integration',
    title: 'Staff-mediated handoff',
    body: 'Staff review the confirmed request and enter it into your existing system. Nothing leaves your control.',
  },
  {
    key: 'export',
    tag: 'Option 3 · File',
    title: 'Approved secure export',
    body: 'A structured file in the format, encryption, transfer channel and deletion procedure your institution approves.',
  },
  {
    key: 'api',
    tag: 'Option 4 · Direct',
    title: 'Authorised API',
    body: 'A direct connection, only after your team grants access, validates the integration and approves the environment.',
  },
]

const AROUND: Feature[] = [
  {
    key: 'dashboard',
    id: 'dashboard',
    icon: 'chart',
    label: 'Manager dashboard',
    title: 'Managers see what is working, by branch.',
    body: 'Branch and operations managers follow requests, completion rates, processing time, errors and service demand, so the pilot is measured on evidence, not impressions.',
    children: (
      <>
        <Points items={['Completion and accuracy', 'Average processing time', 'Demand by service and branch']} />
        <BeingBuilt />
      </>
    ),
  },
  {
    key: 'safe',
    icon: 'bolt',
    label: 'Failure',
    title: 'Fails safely, never twice.',
    body: 'If the network or your system is unavailable, the request shows as not sent, and a duplicate cannot be created by retrying.',
  },
  {
    key: 'secure',
    id: 'controls',
    icon: 'shield',
    label: 'Security controls',
    title: 'Encrypted, role-based, separated by branch.',
    body: (
      <>
        Encryption, role-based access, and separation by organisation and branch are release requirements: each must be in place and
        tested before any real customer data is used. They are listed under{' '}
        <Link className="inline-link" to="/security#release">Before any real customer data</Link>.
      </>
    ),
    children: <BeingBuilt />,
  },
]

/** The Assisa Agent page: how it works, its two screens, who gave each value, what it replaces, how a request gets in, and what surrounds it. */
export default function AssisaAgentScreen() {
  return (
    <>
      <PageHero
        crumbs={[{ label: 'Assisa Agent' }]}
        title={<>Assisa Agent: one conversation in, <em>the right form out.</em></>}
        lede="Our first product sits between your customers and your forms. Staff guide the request, customers explain it in their own words, and Assisa Agent turns it into the exact information your process requires, confirmed before it is sent."
        actions={
          <>
            <Link className="btn btn-primary btn-lg" to="/contact">Discuss a pilot <ArrowIcon /></Link>
            <a className="btn btn-ghost btn-lg" href={TRY_DEMO_URL}>Try the demo</a>
          </>
        }
        visual={<FlowVisual />}
      />

      <StepScroller first />

      <ModesSection />

      <PageSection
        id="conversation"
        kicker="The conversation"
        title="Every value says where it came from."
        lede="A bank’s reviewer needs to know, for each box, whether the customer gave it, corrected it, or staff entered it. A chat tool cannot show that."
      >
        <Features columns={3} items={PROVENANCE} />
        <div id="inputs" className="ps-sub rv">
          <div className="ps-sub-head">
            <span className="ps-kicker">Voice, text &amp; touch</span>
            <p>
              The customer chooses to speak, type, tap, or have staff enter it for them, and can switch part-way without starting again.
              Declining voice is never penalised. English comes first; other languages go live only after native-speaker testing. What
              Assisa Agent will never ask for is on <Link className="inline-link" to="/security#sensitive">Security</Link>.
            </p>
          </div>
        </div>
      </PageSection>

      <PageSection
        id="replaces"
        kicker="The alternative"
        title="What this replaces."
        lede="The comparison that matters is not another vendor. It is the desk, the queue and the paper form."
      >
        <Compare left={BEFORE} right={AFTER} glyph="swap" />
      </PageSection>

      <PageSection
        id="connect"
        kicker="Getting it in"
        title="One approved route, chosen before the pilot."
        lede="No core-system replacement. Your institution chooses one way for confirmed requests to reach your system, and nothing is written to it without your approval."
      >
        <Spectrum items={HANDOFFS} from="No integration needed" to="Direct connection" />
        <BeingBuilt>Options 1 and 2 need no connection, so a pilot can start with them. Connecting to your own systems (options 3 and 4) is being built.</BeingBuilt>

        <div className="ps-sub rv">
          <div className="ps-sub-head">
            <span className="ps-kicker">Honest status, every time</span>
            <p>A request is only shown as Submitted after your system acknowledges it. References come only from your system.</p>
          </div>
          <StatusFlow />
        </div>
      </PageSection>

      <PageSection id="around" kicker="Around the form" title="Measured, and built to fail safely.">
        <Features columns={3} items={AROUND} />
      </PageSection>

      <PageEnd
        next={{ title: 'Solutions', desc: 'Where Assisa Agent fits, starting with banking.', to: '/solutions' }}
        title="Try it on your workflow."
        desc="Bring one intake form, and we will show how Assisa Agent would fill it."
      />
    </>
  )
}
