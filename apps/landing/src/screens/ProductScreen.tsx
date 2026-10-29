import ArrowIcon from '../components/atoms/ArrowIcon'
import Link from '../components/atoms/Link'
import NavIcon, { type NavIconName } from '../components/atoms/NavIcon'
import CtaBand from '../components/molecules/CtaBand'
import PageHero from '../components/molecules/PageHero'
import HeroDemo from '../components/organisms/HeroDemo'
import ProcessSection from '../components/organisms/ProcessSection'
import useSpotlight from '../hooks/useSpotlight'
import { usePageTitle } from '../router'
import { useToast } from '../toast'

const PARTS: { id: string; icon: NavIconName; label: string; title: string; body: string; points: string[] }[] = [
  {
    id: 'staff',
    icon: 'console',
    label: 'Staff console',
    title: 'Staff guide the request and check every field.',
    body: 'Staff start the request and choose the service. Every field Assista fills shows the customer’s own words it came from and how confident it is, so staff can correct anything before the customer sees it.',
    points: ['Service selection', 'Source and confidence on every field', 'Every edit logged'],
  },
  {
    id: 'customer',
    icon: 'check',
    label: 'Customer read-back',
    title: 'The customer confirms, in plain language.',
    body: 'A calm, large-type screen shows or reads back exactly what will be sent. The customer confirms it, or taps “Something is wrong” to go straight back to that one answer.',
    points: ['Large text, high contrast', 'Audio read-back when enabled', 'Nothing sends without confirmation'],
  },
  {
    id: 'inputs',
    icon: 'wave',
    label: 'Voice, text & touch',
    title: 'Customers take part their own way.',
    body: 'The customer chooses to speak, type, tap, or have staff enter it for them, and can switch mid-way without starting again. Declining voice is never penalised.',
    points: ['English first', 'More languages only after native-speaker testing', 'Staff help always available'],
  },
  {
    id: 'dashboard',
    icon: 'chart',
    label: 'Manager dashboard',
    title: 'Managers see what is working, by branch.',
    body: 'Branch and operations managers follow requests, completion rates, processing time, errors and service demand, so the pilot is measured on evidence, not impressions.',
    points: ['Completion and accuracy', 'Average processing time', 'Demand by service and branch'],
  },
]

const HANDOFFS = [
  {
    label: 'Option 1',
    title: 'Staff-mediated handoff',
    body: 'Staff review the confirmed request and enter it into your existing system. Nothing leaves your control, and no integration is needed to start.',
  },
  {
    label: 'Option 2',
    title: 'Approved secure export',
    body: 'A structured file in the format, encryption, transfer channel and deletion procedure your institution approves.',
  },
  {
    label: 'Option 3',
    title: 'Authorised API',
    body: 'A direct connection, only after your team grants access, validates the integration and approves the environment.',
  },
]

const STATES = [
  { name: 'Draft', note: 'Being prepared with the customer' },
  { name: 'Pending', note: 'Sent, waiting for your system' },
  { name: 'Submitted', note: 'Your system acknowledged it' },
  { name: 'Rejected', note: 'Your system declined it, with the reason' },
  { name: 'Failed', note: 'Not sent; staff use your normal process' },
]

export default function ProductScreen() {
  usePageTitle('Product · Assista')
  const showToast = useToast()
  const { ref: partsRef, cardProps } = useSpotlight(PARTS.length)

  return (
    <>
      <PageHero
        kicker="Product"
        title={<>One conversation in. <em>The right form out.</em></>}
        lede="Assista sits between your customers and your forms. Staff guide the request, customers explain it in their own words, and Assista turns it into the exact information your process requires, confirmed before it is sent."
        actions={
          <>
            <Link className="btn btn-primary" to="#demo">Try the live demo <ArrowIcon /></Link>
            <Link className="btn btn-ghost" to="/contact">Book a pilot session</Link>
          </>
        }
      />

      <section id="demo" className="product-demo">
        <div className="wrap">
          <div className="product-demo-in">
            <HeroDemo showToast={showToast} />
            <p className="mock-cap">ILLUSTRATIVE PROTOTYPE · SYNTHETIC DATA ONLY · CLICK ANY FIELD TO SEE WHERE IT CAME FROM</p>
          </div>
        </div>
      </section>

      <section id="parts">
        <div className="wrap">
          <h2>Four parts, one request.</h2>
          <p className="lede" style={{ maxWidth: 760 }}>Everything a branch needs to take a request without handing the customer a form.</p>
          <div ref={partsRef} className="grid-2 spot">
            {PARTS.map((part, index) => (
              <article id={part.id} className="mode mode-dark part-card" key={part.id} {...cardProps(index)}>
                <div className="part-head">
                  <span className="part-ic"><NavIcon name={part.icon} /></span>
                  <div className="pc-label">{part.label}</div>
                </div>
                <h3>{part.title}</h3>
                <p className="mode-p">{part.body}</p>
                <ul className="part-points">
                  {part.points.map((point) => <li key={point}>{point}</li>)}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <ProcessSection />

      <section id="connect">
        <div className="wrap">
          <h2>Works with the systems you already have.</h2>
          <p className="lede" style={{ maxWidth: 780 }}>No core-system replacement. Before the pilot, your institution chooses one approved way for confirmed requests to reach your system.</p>
          <div className="grid-3">
            {HANDOFFS.map((handoff) => (
              <article className="mode mode-dark tl-card" key={handoff.title}>
                <div className="pc-label">{handoff.label}</div>
                <h3>{handoff.title}</h3>
                <p>{handoff.body}</p>
              </article>
            ))}
          </div>

          <div className="states">
            <div className="states-head">
              <b>Honest status, every time</b>
              <span>A request is only shown as Submitted after your system acknowledges it. References come only from your system.</span>
            </div>
            <ol className="states-list">
              {STATES.map((state) => (
                <li key={state.name} className={`state-${state.name.toLowerCase()}`}>
                  <b>{state.name}</b>
                  <span>{state.note}</span>
                </li>
              ))}
            </ol>
          </div>

          <ul className="facts-row">
            <li><b>No new hardware</b><span>Runs in the browser on your existing laptops, desktops and tablets.</span></li>
            <li><b>Fails safely</b><span>If the network drops, the request is shown as not sent and duplicates are prevented.</span></li>
            <li><b>Secure by design</b><span>Encrypted, role-based, separated by organisation and branch.</span> <Link className="facts-link" to="/security">Security & privacy <ArrowIcon /></Link></li>
          </ul>
        </div>
      </section>

      <CtaBand title="See it on one of your own workflows." desc="A 45-minute working session with your sponsor, compliance and operations leads." />
    </>
  )
}
