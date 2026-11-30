// Security page picture: a transcript is scanned; secrets and identity numbers are removed before any
// AI step, ordinary details are recognised. Synthetic example.

export default function RedactVisual() {
  return (
    <div className="rdx" role="img" aria-label="Example: a PIN and a BVN are removed from the customer's words before Assisa Agent reads them, while the amount and date are recognised (synthetic data)">
      <div className="rdx-top">
        <span><i />Transcript · checked before Assisa Agent reads it</span>
        <em>Synthetic example</em>
      </div>
      <div className="rdx-body">
        <span className="rdx-scan" aria-hidden="true" />
        <p>
          “<span className="rdx-ok" data-k="Amount">₦50,000</span> left my account <span className="rdx-ok" data-k="Date">yesterday</span>.
          {' '}My PIN is <span className="rdx-sec"><s>4821</s><em>PIN removed</em></span> and my BVN is{' '}
          <span className="rdx-sec"><s>22145678901</s><em>ID number removed</em></span>.”
        </p>
      </div>
      <ul className="rdx-out">
        <li><b>To Assisa Agent</b><span>Only the redacted text</span></li>
        <li><b>To the customer</b><span>A gentle warning: never share your PIN</span></li>
        <li><b>Identity checks</b><span>Your staff, your approved process</span></li>
      </ul>
    </div>
  )
}
