import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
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
import { usePageTitle } from '../../app/router'

const MORE_PARTS: Feature[] = [
  {
    key: 'inputs',
    id: 'inputs',
    icon: 'wave',
    label: 'Voice, text & touch',
    title: 'Customers take part their own way.',
    body: 'The customer chooses to speak, type, tap, or have staff enter it for them, and can switch mid-way without starting again. Declining voice is never penalised.',
    children: <Points items={['English first', 'More languages only after native-speaker testing', 'Staff help always available']} />,
  },
  {
    key: 'dashboard',
    id: 'dashboard',
    icon: 'chart',
    label: 'Manager dashboard',
    title: 'Managers see what is working, by branch.',
    body: 'Branch and operations managers follow requests, completion rates, processing time, errors and service demand, so the pilot is measured on evidence, not impressions.',
    children: <Points items={['Completion and accuracy', 'Average processing time', 'Demand by service and branch']} />,
  },
]

const HANDOFFS: SpectrumStop[] = [
  {
    key: 'print',
    tag: 'Option 1 · No integration',
    title: 'Printable form',
    body: 'Assisa fills your own form, ready to print. The customer signs it by hand and it joins your paper process. It shows as Submitted only once staff record your reference.',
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

const FACTS: Feature[] = [
  { key: 'hw', icon: 'console', title: 'No new hardware', body: 'Runs in the browser on your existing laptops, desktops and tablets.' },
  { key: 'safe', icon: 'bolt', title: 'Fails safely', body: 'If the network drops, the request is shown as not sent and duplicates are prevented.' },
  { key: 'secure', icon: 'shield', title: 'Secure by design', body: 'Encrypted, role-based, and separated by organisation and branch.' },
]

export default function ProductScreen() {
  usePageTitle('Product · Assisa')

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Product' }]}
        title={<>One conversation in. <em>The right form out.</em></>}
        lede="Assisa sits between your customers and your forms. Staff guide the request, customers explain it in their own words, and Assisa turns it into the exact information your process requires, confirmed before it is sent."
        actions={
          <>
            <Link className="btn btn-primary btn-lg" to="/contact">Plan a trial <ArrowIcon /></Link>
            <a className="btn btn-ghost btn-lg" href={TRY_DEMO_URL}>Try the demo</a>
          </>
        }
        visual={<FlowVisual />}
      />

      <PageSection
        kicker="Capabilities"
        title="Two jobs, two pages."
        lede="Assisa does two things end to end. Each has a page of its own, so you can read the half you are being asked about."
      >
        <Features
          columns={2}
          items={[
            {
              key: 'conversation',
              icon: 'wave',
              label: 'Capability',
              title: 'The conversation',
              body: 'What someone says becomes the institution’s form, one question at a time, read back before it counts — with the source of every value kept.',
              children: (
                <Link className="btn btn-ghost" to="/product/conversation">
                  How the conversation works <ArrowIcon />
                </Link>
              ),
            },
            {
              key: 'filing',
              icon: 'flag',
              label: 'Capability',
              title: 'Filing & tracking',
              body: 'The confirmed request reaches your process through a route you approve, and the customer is told the truth about what your system did with it.',
              children: (
                <Link className="btn btn-ghost" to="/product/filing">
                  How filing and status work <ArrowIcon />
                </Link>
              ),
            },
          ]}
        />
      </PageSection>

      <ModesSection tight />

      <StepScroller />

      <PageSection id="parts" kicker="Inputs & reporting" title="Any input, full reporting." lede="Customers take part the way that suits them, and managers see what is working.">
        <Features columns={2} items={MORE_PARTS} />
      </PageSection>

      <PageSection
        id="connect"
        kicker="Integration"
        title="Works with your systems."
        lede="No core-system replacement. Before the pilot, your institution chooses one approved way for confirmed requests to reach your system."
      >
        <Spectrum items={HANDOFFS} from="No integration needed" to="Direct connection" />

        <div className="ps-sub rv">
          <div className="ps-sub-head">
            <span className="ps-kicker">Honest status, every time</span>
            <p>A request is only shown as Submitted after your system acknowledges it. References come only from your system.</p>
          </div>
          <StatusFlow />
        </div>

        <Features columns={3} items={FACTS} />
      </PageSection>

      <PageEnd
        next={{ title: 'Solutions', desc: 'Where Assisa fits, starting with banking.', to: '/solutions/banking' }}
        title="Try it on your workflow."
        desc="Bring one intake form, and we will show how Assisa would fill it."
      />
    </>
  )
}
