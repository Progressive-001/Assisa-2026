// Security page picture: a transcript is scanned; secrets such as a PIN or OTP are removed before any
// AI step, ordinary details are recognised. Synthetic example.

export default function RedactVisual() {
  return (
    <div className="rdx" role="img" aria-label="Example: a PIN and an OTP are removed from the customer's words before Assisa Agent reads them, while the amount and date are recognised (synthetic data)">
      <div className="rdx-top">
        <span><i />Transcript · checked before Assisa Agent reads it</span>
        <em>Synthetic example</em>
      </div>
      <div className="rdx-body">
        <span className="rdx-scan" aria-hidden="true" />
        <p>
          “<span className="rdx-ok" data-k="Amount">₦50,000</span> left my account <span className="rdx-ok" data-k="Date">yesterday</span>.
          {' '}My PIN is <span className="rdx-sec"><s>4821</s><em>PIN removed</em></span> and the OTP is{' '}
          <span className="rdx-sec"><s>552031</s><em>OTP removed</em></span>.”
        </p>
      </div>
      <ul className="rdx-out">
        <li><b>To Assisa Agent</b><span>Only the redacted text</span></li>
        <li><b>To the customer</b><span>A gentle warning: never share your PIN</span></li>
        <li><b>A BVN or NIN</b><span>Only in the bank’s masked box, never sent to the AI</span></li>
      </ul>
    </div>
  )
}
