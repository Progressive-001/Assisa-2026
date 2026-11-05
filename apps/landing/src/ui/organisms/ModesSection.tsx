import PageSection from '../molecules/PageSection'

const STAFF_FEATURES = [
  { b: 'One clear queue', t: 'new, in-progress, pending, and failed submissions, honestly labelled' },
  { b: 'Every value shows its source', t: 'customer, transcribed, understood by Assisa, or staff-entered' },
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
    <ul className="duo-list">
      {items.map((item) => (
        <li key={item.b}>
          <b>{item.b}</b>
          <span>{item.t}</span>
        </li>
      ))}
    </ul>
  )
}

/** Staff console and customer screens, on the Product page: two open halves, each with its own screen. */
export default function ModesSection({ tight = false }: { tight?: boolean }) {
  return (
    <PageSection
      id="modes"
      className={tight ? 'is-first' : undefined}
      kicker="Two screens, one request"
      title="One screen each: staff and customer."
      lede="A precise console for staff, and a calm read-back for the customer. Both show the same request."
    >
      <div className="duo">
        <div id="staff" className="duo-side rv">
          <span className="duo-label">Staff console</span>
          <h3>Precision for the people who operate it.</h3>
          <div className="duo-screen mode-preview staff-preview" aria-hidden="true">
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
        </div>

        <div id="customer" className="duo-side rv" style={{ ['--d' as string]: '120ms' }}>
          <span className="duo-label">Customer screen</span>
          <h3>Calm for the person it is about.</h3>
          <div className="duo-screen mode-preview cust-preview" aria-hidden="true">
            <div className="cp-title">Is this correct?</div>
            <div className="cp-kv"><span>Amount</span><b>₦50,000</b></div>
            <div className="cp-kv"><span>Date</span><b>27 Oct 2026</b></div>
            <div className="cp-actions">
              <span className="cp-yes">✓ Yes, this is correct</span>
              <span className="cp-no">Something is wrong</span>
            </div>
          </div>
          <FeatureList items={CUSTOMER_FEATURES} />
        </div>
      </div>
    </PageSection>
  )
}
