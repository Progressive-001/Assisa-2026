// Assisa Agent page picture: the customer's words go in, Assisa Agent understands them, the bank's form comes out.
// Synthetic example. Loops gently; with reduced motion it shows the finished state.

const FIELDS = [
  { k: 'Complaint', v: 'Unauthorised debit' },
  { k: 'Amount', v: '₦50,000' },
  { k: 'Date', v: '27 Oct 2026', check: true },
  { k: 'Account', v: '•••• 4821' },
]

const BARS = [6, 12, 20, 14, 26, 18, 10, 22, 30, 16, 8, 18, 24, 12, 6, 14, 20, 10]

export default function FlowVisual() {
  return (
    <div className="fv" role="img" aria-label="Example: a customer's spoken words become a filled complaint form, confirmed by the customer (synthetic data)">
      <div className="fv-said">
        <span className="fv-k"><i className="fv-live" />Customer · speaking</span>
        <p>“₦50,000 was deducted from my account yesterday and I don’t know why.”</p>
        <div className="fv-wave" aria-hidden="true">
          {BARS.map((h, i) => <i key={i} style={{ ['--h' as string]: `${h}px`, ['--i' as string]: i }} />)}
        </div>
      </div>

      <div className="fv-link" aria-hidden="true"><i /></div>

      <div className="fv-core" aria-hidden="true">
        <div className="fv-orb">
          <span className="fv-ring r1" />
          <span className="fv-ring r2" />
          <span className="fv-ring r3" />
          <span className="fv-mark">A</span>
        </div>
        <ul className="fv-tasks">
          <li>Understands</li>
          <li>Asks what’s missing</li>
          <li>Reads it back</li>
        </ul>
      </div>

      <div className="fv-link" aria-hidden="true"><i /></div>

      <div className="fv-form">
        <div className="fv-form-top">
          <span>Complaint form</span>
          <em>Your bank’s fields</em>
        </div>
        <dl>
          {FIELDS.map((field, i) => (
            <div key={field.k} style={{ ['--i' as string]: i }}>
              <dt>{field.k}</dt>
              <dd>{field.v}{field.check && <em>check</em>}</dd>
            </div>
          ))}
        </dl>
        <div className="fv-ok"><span>✓</span>Customer confirmed · ready for staff</div>
      </div>
    </div>
  )
}
