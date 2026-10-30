import ArrowIcon from '../components/atoms/ArrowIcon'
import Link from '../components/atoms/Link'
import NavIcon from '../components/atoms/NavIcon'
import CardGrid, { type Card } from '../components/molecules/CardGrid'
import PageEnd from '../components/molecules/PageEnd'
import PageHero from '../components/molecules/PageHero'
import SectionHead from '../components/molecules/SectionHead'
import StatusFlow from '../components/molecules/StatusFlow'
import ModesSection from '../components/organisms/ModesSection'
import ProcessSection from '../components/organisms/ProcessSection'
import { usePageTitle } from '../router'

const Points = ({ items }: { items: string[] }) => (
  <ul className="card-chips">{items.map((item) => <li key={item}>{item}</li>)}</ul>
)

const MORE_PARTS: Card[] = [
  {
    key: 'inputs',
    id: 'inputs',
    icon: <NavIcon name="wave" />,
    label: 'Voice, text & touch',
    title: 'Customers take part their own way.',
    body: 'The customer chooses to speak, type, tap, or have staff enter it for them, and can switch mid-way without starting again. Declining voice is never penalised.',
    children: <Points items={['English first', 'More languages only after native-speaker testing', 'Staff help always available']} />,
  },
  {
    key: 'dashboard',
    id: 'dashboard',
    icon: <NavIcon name="chart" />,
    label: 'Manager dashboard',
    title: 'Managers see what is working, by branch.',
    body: 'Branch and operations managers follow requests, completion rates, processing time, errors and service demand, so the pilot is measured on evidence, not impressions.',
    children: <Points items={['Completion and accuracy', 'Average processing time', 'Demand by service and branch']} />,
  },
]

const HANDOFFS: Card[] = [
  {
    key: 'print',
    label: 'Option 1 · No integration',
    title: 'Printable form',
    body: 'Assisa fills your own form, ready to print. The customer signs it by hand and it joins your paper process. It shows as Submitted only once staff record your reference.',
  },
  {
    key: 'staff',
    label: 'Option 2 · No integration',
    title: 'Staff-mediated handoff',
    body: 'Staff review the confirmed request and enter it into your existing system. Nothing leaves your control.',
  },
  {
    key: 'export',
    label: 'Option 3 · File',
    title: 'Approved secure export',
    body: 'A structured file in the format, encryption, transfer channel and deletion procedure your institution approves.',
  },
  {
    key: 'api',
    label: 'Option 4 · Direct',
    title: 'Authorised API',
    body: 'A direct connection, only after your team grants access, validates the integration and approves the environment.',
  },
]

const FACTS = [
  { title: 'No new hardware', body: 'Runs in the browser on your existing laptops, desktops and tablets.' },
  { title: 'Fails safely', body: 'If the network drops, the request is shown as not sent and duplicates are prevented.' },
  { title: 'Secure by design', body: 'Encrypted, role-based, and separated by organisation and branch.' },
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
            <Link className="btn btn-primary" to="/contact">Book a pilot session <ArrowIcon /></Link>
            <Link className="btn btn-ghost" to="/">Try the live demo</Link>
          </>
        }
      />

      <ModesSection tight />

      <section id="parts">
        <div className="wrap">
          <SectionHead title="Any input, full reporting." lede="Customers take part the way that suits them, and managers see what is working." />
          <CardGrid columns={2} items={MORE_PARTS} />
        </div>
      </section>

      <ProcessSection />

      <section id="connect">
        <div className="wrap">
          <SectionHead
            title="Works with your systems."
            lede="No core-system replacement. Before the pilot, your institution chooses one approved way for confirmed requests to reach your system."
          />
          <CardGrid columns={4} items={HANDOFFS} />

          <div className="tile states">
            <div className="pc-label">Honest status, every time</div>
            <p className="tile-lede">A request is only shown as Submitted after your system acknowledges it. References come only from your system.</p>
            <StatusFlow />
          </div>

          <ul className="tile-row">
            {FACTS.map((fact) => (
              <li key={fact.title} className="tile">
                <b>{fact.title}</b>
                <span>{fact.body}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <PageEnd
        next={{ title: 'Solutions', desc: 'Where Assisa fits, starting with banking.', to: '/solutions/banking' }}
        title="Try it on your workflow."
        desc="Bring one intake form, and we will show how Assisa would fill it."
      />
    </>
  )
}
