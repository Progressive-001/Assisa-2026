import ArrowIcon from '../components/atoms/ArrowIcon'
import Link from '../components/atoms/Link'
import CardGrid, { type Card } from '../components/molecules/CardGrid'
import PageEnd from '../components/molecules/PageEnd'
import PageHero from '../components/molecules/PageHero'
import SectionHead from '../components/molecules/SectionHead'
import { usePageTitle } from '../router'

// Content from PRD v1.2: §14 AI responsibilities, §16 security, §17 privacy, §18 audit.

const List = ({ items }: { items: string[] }) => <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>

const AI_ROLE: Card[] = [
  {
    key: 'may',
    label: 'AI may',
    title: 'Do limited, testable tasks',
    tone: 'list',
    children: (
      <List
        items={[
          'Transcribe speech, through a processing path your institution approves',
          'Recognise what the customer is asking for',
          'Pull ordinary details, such as amount, date and type, from their words',
          'Notice what is missing and ask a plain-language question',
          'Translate, only for languages that have passed evaluation',
        ]}
      />
    ),
  },
  {
    key: 'never',
    label: 'AI never decides',
    title: 'Anything that affects the customer’s outcome',
    tone: 'never',
    children: (
      <List
        items={[
          'Whether a complaint or request is valid',
          'Refunds or financial outcomes',
          'Account changes or transaction approvals',
          'Identity verification results',
          'Regulatory or eligibility decisions',
        ]}
      />
    ),
  },
]

const SENSITIVE: Card[] = [
  {
    key: 'secrets',
    label: 'Never requested',
    title: 'PINs, passwords and OTPs',
    body: 'Assista never asks for them. If a customer starts to say one, the flow stops, nothing is stored, and the customer is reminded never to share it.',
  },
  {
    key: 'identity',
    label: 'A separate route',
    title: 'BVN, NIN and identity checks',
    body: 'Identity numbers never pass through the AI conversation. The customer is routed to your approved secure process, and Assista receives only the minimum result it needs to continue.',
  },
  {
    key: 'audio',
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

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Resources' }, { label: 'Security & privacy' }]}
        title={<>AI organises. <em>People decide.</em></>}
        lede="Assista is designed for your security, privacy and compliance teams from day one. Here is what it does, what it never touches, and how every request can be traced."
        actions={
          <>
            <Link className="btn btn-primary" to="/contact">Book a pilot session <ArrowIcon /></Link>
            <Link className="btn btn-ghost" to="/faq">Read the FAQ</Link>
          </>
        }
      />

      <section className="tight-top">
        <div className="wrap">
          <SectionHead title="What AI can and can’t do." lede="AI assists the workflow. Staff review every request, the customer confirms it, and your institution decides." />
          <CardGrid columns={2} items={AI_ROLE} />
        </div>
      </section>

      <section>
        <div className="wrap">
          <SectionHead title="Sensitive data stays out." lede="These exclusions are built into how data moves through the system, not left to an instruction to the AI." />
          <CardGrid columns={3} items={SENSITIVE} />
        </div>
      </section>

      <section>
        <div className="wrap">
          <div className="audit">
            <div>
              <SectionHead title="Every step is logged." lede="Each step records who did what and when, and every field keeps its source, without copying sensitive values into the log." />
              <ul className="card-chips audit-sources" aria-label="Field sources">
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
          <SectionHead title="Security controls." lede="Each one must be in place and tested before any real customer data is used." />
          <ul className="tile controls">
            {CONTROLS.map((control) => <li key={control}>{control}</li>)}
          </ul>
          <p className="fine-print">
            These are the product’s release requirements, not a certification. Live use requires your institution’s security,
            privacy and legal review, a documented data-flow assessment, and technical tests before any real customer data is processed.
          </p>
        </div>
      </section>

      <PageEnd
        next={{ title: 'Pilot programme', desc: 'Scope, timeline and what we measure.', to: '/pilot' }}
        title="Bring your security team."
        desc="We will walk through the data flow, the identity route and the audit trail for your workflow."
      />
    </>
  )
}
