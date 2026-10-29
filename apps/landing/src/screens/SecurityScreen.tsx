import CtaBand from '../components/molecules/CtaBand'
import PageHero from '../components/molecules/PageHero'
import useSpotlight from '../hooks/useSpotlight'
import { usePageTitle } from '../router'

// Content from PRD v1.2: §14 AI responsibilities, §16 security, §17 privacy, §18 audit.

const AI_MAY = [
  'Transcribe speech, through a processing path your institution approves',
  'Recognise what the customer is asking for',
  'Pull ordinary details, such as amount, date and type, from their words',
  'Notice what is missing and ask a plain-language question',
  'Translate, only for languages that have passed evaluation',
]

const AI_NEVER = [
  'Whether a complaint or request is valid',
  'Refunds or financial outcomes',
  'Account changes or transaction approvals',
  'Identity verification results',
  'Regulatory or eligibility decisions',
]

const SENSITIVE = [
  {
    label: 'Never requested',
    title: 'PINs, passwords and OTPs',
    body: 'Assista never asks for them. If a customer starts to say one, the flow stops, nothing is stored, and the customer is reminded never to share it.',
  },
  {
    label: 'A separate route',
    title: 'BVN, NIN and identity checks',
    body: 'Identity numbers never pass through the AI conversation. The customer is routed to your approved secure process, and Assista receives only the minimum result it needs to continue.',
  },
  {
    label: 'Not kept by default',
    title: 'Voice recordings',
    body: 'Raw audio is not retained. Live voice is switched on only after your institution approves the speech provider, its retention terms and the data flow.',
  },
]

const AUDIT = [
  ['09:41', 'Session started'],
  ['09:42', 'Approved notice shown; customer choice recorded'],
  ['09:43', 'Customer statement captured'],
  ['09:44', 'Complaint fields extracted'],
  ['09:45', 'Staff corrected date'],
  ['09:46', 'Customer confirmed critical fields'],
  ['09:47', 'Institution acknowledged submission'],
  ['09:47', 'Institution reference received'],
]

const SOURCES = ['Customer-provided', 'AI-transcribed', 'AI-inferred', 'Staff-entered', 'System-generated', 'Verification result']

const CONTROLS = [
  'Encryption in transit (TLS) and at rest',
  'Role-based access and least privilege',
  'Separation by organisation and branch',
  'Staff sign-in, session timeout and re-authentication',
  'Audit logs without sensitive values',
  'Secrets management and key rotation',
  'Rate limiting, input validation and abuse controls',
  'Duplicate-submission prevention',
  'Documented retention and secure deletion',
  'Threat modelling and security review before live data',
]

export default function SecurityScreen() {
  usePageTitle('Security & privacy · Assista')
  const { ref: spotRef, cardProps } = useSpotlight(SENSITIVE.length)

  return (
    <>
      <PageHero
        kicker="Security & privacy"
        title={<>AI organises. <em>People decide.</em></>}
        lede="Assista is designed for your security, privacy and compliance teams from day one. Here is what it does, what it never touches, and how every request can be traced."
      />

      <section className="tight-top">
        <div className="wrap">
          <div className="grid-2">
            <article className="mode mode-dark sec-list">
              <div className="pc-label">AI may</div>
              <h3>Do limited, testable tasks</h3>
              <ul>{AI_MAY.map((item) => <li key={item}>{item}</li>)}</ul>
            </article>
            <article className="mode mode-dark sec-list is-never">
              <div className="pc-label">AI never decides</div>
              <h3>Anything that affects the customer’s outcome</h3>
              <ul>{AI_NEVER.map((item) => <li key={item}>{item}</li>)}</ul>
            </article>
          </div>
        </div>
      </section>

      <section>
        <div className="wrap">
          <h2>Sensitive data stays out of the conversation.</h2>
          <p className="lede" style={{ maxWidth: 780 }}>These exclusions are built into how data moves through the system, not left to an instruction to the AI.</p>
          <div ref={spotRef} className="grid-3 spot">
            {SENSITIVE.map((item, index) => (
              <article className="mode mode-dark tl-card" key={item.title} {...cardProps(index)}>
                <div className="pc-label">{item.label}</div>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section>
        <div className="wrap">
          <div className="audit">
            <div>
              <h2>Every request leaves a trail.</h2>
              <p className="lede">Each step records who did what and when, and every field keeps its source, without copying sensitive values into the log.</p>
              <ul className="pc-chips audit-sources" aria-label="Field sources">
                {SOURCES.map((source) => <li key={source}>{source}</li>)}
              </ul>
            </div>
            <div className="audit-log" aria-label="Example audit trail (synthetic)">
              <div className="audit-log-top"><span>Request · audit trail</span><em>Synthetic example</em></div>
              <ol>
                {AUDIT.map(([time, event]) => (
                  <li key={event}><time>{time}</time><span>{event}</span></li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="wrap">
          <h2>Security controls, required before release.</h2>
          <ul className="controls">
            {CONTROLS.map((control) => <li key={control}>{control}</li>)}
          </ul>
          <p className="fine-print">
            These are the product’s release requirements. They are not a certification. Live use requires your institution’s security,
            privacy and legal review, a documented data-flow assessment, and technical tests before any real customer data is processed.
          </p>
        </div>
      </section>

      <CtaBand title="Bring your security team to the first session." desc="We will walk through the data flow, the identity route and the audit trail for your workflow." />
    </>
  )
}
