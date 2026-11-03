import useSpotlight from '../../lib/hooks/useSpotlight'
import SectionHead from '../molecules/SectionHead'

const STAFF_FEATURES = [
  { b: 'One clear queue', t: 'new, in-progress, pending, and failed submissions, honestly labelled' },
  { b: 'Every value shows its source', t: 'customer, AI-transcribed, AI-inferred, or staff-entered' },
  { b: 'Unclear fields flagged', t: 'for staff to check; every change is recorded in the audit trail' },
  { b: 'Submit stays locked', t: 'until the customer has confirmed the critical fields' },
]

const CUSTOMER_FEATURES = [
  { b: 'Large text, large targets', t: 'minimum 18px type and 56px touch areas' },
  { b: 'Read it or hear it', t: 'plain-language summary with audio read-back' },
  { b: 'Correct anything', t: '“Something is wrong” is as prominent as confirming' },
  { b: 'Leave with a reference', t: 'displayed, spoken, printed, or by SMS where the institution approves it' },
]

// Illustrative, synthetic queue rows for the staff preview.
const QUEUE = [
  { what: 'Unauthorised transaction', amount: '₦50,000', status: 'New', tone: 'new' },
  { what: 'Failed transfer', amount: '₦12,500', status: 'In progress', tone: 'progress' },
  { what: 'Card debited twice', amount: '₦8,200', status: 'Pending', tone: 'pending' },
  { what: 'ATM did not dispense', amount: '₦20,000', status: 'Failed', tone: 'failed' },
]

function FeatureList({ items }: { items: { b: string; t: string }[] }) {
  return (
    <ul className="mode-list">
      {items.map((item) => (
        <li key={item.b}>
          <b>{item.b}</b>
          <span>{item.t}</span>
        </li>
      ))}
    </ul>
  )
}

/** Staff console and customer screens, on the Product page. `tight` sits it just under the page header. */
export default function ModesSection({ tight = false }: { tight?: boolean }) {
  const { ref: spotRef, cardProps } = useSpotlight(2)

  return (
    <section id="modes" className={tight ? 'tight-top' : undefined}>
      <div className="wrap">
        <SectionHead
          title="One screen each: staff and customer."
          lede="Two screens for one request: a precise console for staff, and a calm read-back for the customer."
        />

        <div ref={spotRef} className="modes spot" role="group" aria-label="Staff and customer screens">
          <article id="staff" className="mode mode-dark" {...cardProps(0)}>
            <div className="pc-label">Staff console · Dark</div>
            <h3>Precision for the people who operate it</h3>

            <div className="mode-preview staff-preview" aria-hidden="true">
              <div className="sp-head"><span>Queue</span><span>4 requests</span></div>
              {QUEUE.map((row) => (
                <div className="sp-row" key={row.what}>
                  <span className="sp-what">{row.what}</span>
                  <span className="sp-amt">{row.amount}</span>
                  <span className={`sp-status sp-${row.tone}`}>{row.status}</span>
                </div>
              ))}
            </div>

            <FeatureList items={STAFF_FEATURES} />
          </article>

          <article id="customer" className="mode mode-light" {...cardProps(1)}>
            <div className="pc-label">Customer screens · Light</div>
            <h3>Calm for the person it is about</h3>

            <div className="mode-preview cust-preview" aria-hidden="true">
              <div className="cp-title">Is this correct?</div>
              <div className="cp-kv"><span>Amount</span><b>₦50,000</b></div>
              <div className="cp-kv"><span>Date</span><b>27 Oct 2026</b></div>
              <div className="cp-actions">
                <span className="cp-yes">✓ Yes, this is correct</span>
                <span className="cp-no">Something is wrong</span>
              </div>
            </div>

            <FeatureList items={CUSTOMER_FEATURES} />
          </article>
        </div>
      </div>
    </section>
  )
}
