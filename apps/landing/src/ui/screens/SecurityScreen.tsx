import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import CardGrid, { type Card } from '../molecules/CardGrid'
import PageEnd from '../molecules/PageEnd'
import PageHero from '../molecules/PageHero'
import SectionHead from '../molecules/SectionHead'
import { usePageTitle } from '../../app/router'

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
    body: 'Assisa never asks for them. If a customer starts to share one, it is removed from the text before any AI step and the customer is gently warned.',
  },
  {
    key: 'identity',
    label: 'A separate route',
    title: 'BVN, NIN and identity checks',
    body: 'Assisa never asks for identity numbers and removes them from the text if they are shared. Identity checks happen in your own approved process, with your staff.',
  },
  {
    key: 'audio',
    label: 'Your approval first',
    title: 'Voice recordings',
    body: 'Speech is sent to a speech-to-text provider before the text is redacted. Voice is switched on only after you approve that provider, its data flow and retention. Until then, customers use text, touch or staff help.',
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
  usePageTitle('Security & privacy · Assisa')

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Resources' }, { label: 'Security & privacy' }]}
        title={<>AI organises. <em>People decide.</em></>}
        lede="Built for your security, privacy and compliance teams. Here is what Assisa does, what it never asks for, and what must be in place before any real customer data is used."
        actions={
          <>
            <Link className="btn btn-primary" to="/contact">Plan a trial <ArrowIcon /></Link>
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
          <SectionHead title="Sensitive data has hard boundaries." lede="Built into how data moves, not left to an instruction to the AI. One thing to know: spoken audio reaches the speech provider before redaction." />
          <CardGrid columns={3} items={SENSITIVE} />
        </div>
      </section>

      <section>
        <div className="wrap">
          <div className="audit">
            <div>
              <SectionHead title="Every step leaves a trace." lede="Each step records who did what and when, and every field keeps its source, without copying sensitive values into the log. In the prototype the trail lives in the app; for a pilot it is stored durably in your approved system." />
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
          <SectionHead title="Before any real customer data." lede="Assisa is a working prototype, not yet a live bank service. Each control below must be in place and tested before a pilot uses real customer data." />
          <ul className="tile controls">
            {CONTROLS.map((control) => <li key={control}>{control}</li>)}
          </ul>
          <p className="fine-print">
            These are release requirements, not implemented controls or a certification. Live use requires your institution’s
            security, privacy and legal review, an approved speech-provider and data-flow assessment, persistent audited storage,
            and technical tests before any real customer data is processed.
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
