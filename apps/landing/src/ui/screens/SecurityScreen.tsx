import ArrowIcon from '../atoms/ArrowIcon'
import BeingBuilt from '../atoms/BeingBuilt'
import Link from '../atoms/Link'
import Compare, { type CompareSide } from '../molecules/Compare'
import Features, { type Feature } from '../molecules/Features'
import PageEnd from '../molecules/PageEnd'
import PageHero from '../molecules/PageHero'
import PageSection from '../molecules/PageSection'
import RedactVisual from '../organisms/visuals/RedactVisual'

// Content from PRD v1.2: §14 AI responsibilities, §16 security, §17 privacy, §18 audit.

const AI_MAY: CompareSide = {
  label: 'It may',
  title: 'Do limited, testable tasks',
  tone: 'yes',
  items: [
    'Transcribe speech, through a processing path your institution approves',
    'Recognise what the customer is asking for',
    'Pull ordinary details, such as amount, date and type, from their words',
    'Notice what is missing and ask a plain-language question',
    'Translate, only for languages that have passed evaluation',
  ],
}

const AI_NEVER: CompareSide = {
  label: 'It never decides',
  title: 'Anything that affects the customer’s outcome',
  tone: 'no',
  items: [
    'Whether a complaint or request is valid',
    'Refunds or financial outcomes',
    'Account changes or transaction approvals',
    'Identity verification results',
    'Regulatory or eligibility decisions',
  ],
}

const SENSITIVE: Feature[] = [
  {
    key: 'secrets',
    icon: 'shield',
    label: 'Always refused',
    title: 'PINs, OTPs, passwords and card codes',
    body: 'Assisa Agent never asks for one. If a customer starts to share one, it is removed from the text before Assisa Agent reads it, and the customer is gently warned.',
  },
  {
    key: 'identity',
    icon: 'check',
    label: 'Only where the form asks',
    title: 'BVN, NIN and identity checks',
    body: 'Taken only when the bank’s own form has that box. It is typed by default, masked, never sent to the AI or the cloud voice, and read back as “ending 1234”. The customer can give it to staff instead. Identity checks happen in your own approved process, with your staff.',
  },
  {
    key: 'audio',
    icon: 'wave',
    label: 'Listening',
    title: 'Voice and recordings',
    body: 'On a bank’s signed-in kiosk (Bank Privacy Mode), listening happens on the tablet itself, and no audio leaves it. To be understood, only a sentence with the personal details taken out may be sent. On the public demo, listening happens on the visitor’s device when it can handle it (English). Otherwise the voice is sent to OpenAI to be understood, and Pidgin uses the cloud. Recordings are not kept.',
  },
]

/** Who handles what, today, in the prototype and demo. For a pilot, the list your institution approves. */
const PROCESSORS: Feature[] = [
  {
    key: 'speech',
    icon: 'wave',
    label: 'Speech to text',
    title: 'OpenAI',
    body: 'On the public demo, listening happens on the visitor’s device when it can handle it (English). Otherwise spoken answers are sent to OpenAI to be turned into text, before redaction. Requests ask OpenAI not to store them; OpenAI may keep API data for up to 30 days to check for abuse.',
  },
  {
    key: 'understanding',
    icon: 'console',
    label: 'Understanding and voice',
    title: 'OpenAI and Google (Gemini)',
    body: 'OpenAI reads the redacted text to fill the form. It does not decide outcomes or judge identity. Assisa Agent’s own lines are spoken by OpenAI or Gemini.',
  },
  {
    key: 'storage',
    icon: 'shield',
    label: 'Hosting and storage',
    title: 'Vercel and Upstash',
    body: 'Vercel hosts the site and our server. Upstash keeps the demo’s counts and feedback. The demo saves no conversation, and no bank data is stored until a pilot agreement says so.',
  },
  {
    key: 'approval',
    icon: 'flag',
    label: 'Your approval gate',
    title: 'Cloud voice stays off until you approve',
    body: 'In a pilot, cloud voice is switched on only after your security team approves this list. If they say no, the pilot still runs on text, touch and staff help, and Bank Privacy Mode keeps listening on the tablet.',
  },
]

const AUDIT = [
  ['09:41', 'Session started'],
  ['09:42', 'Approved notice shown; customer choice recorded'],
  ['09:43', 'Customer’s answers filled into the form'],
  ['09:44', 'Complaint boxes completed'],
  ['09:45', 'Staff corrected date'],
  ['09:46', 'Customer confirmed critical fields'],
  ['09:47', 'Institution acknowledged submission'],
  ['09:47', 'Institution reference received'],
]

const SOURCES = ['Given by the customer', 'Entered by staff', 'Corrected by the customer', 'Confirmed, with the time']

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
  return (
    <>
      <PageHero
        crumbs={[{ label: 'Security' }]}
        title={<>Assisa Agent organises. <em>People decide.</em></>}
        lede="Built for your security, privacy and compliance teams. Here is what it does, what it never asks for, and what must be in place before any real customer data is used."
        actions={
          <>
            <Link className="btn btn-primary btn-lg" to="/contact">Discuss a pilot <ArrowIcon /></Link>
            <Link className="btn btn-ghost btn-lg" to="/faq">Read the FAQ</Link>
          </>
        }
        visual={<RedactVisual />}
      />

      <PageSection className="is-first" kicker="Responsibilities" title="What Assisa Agent can and can’t do." lede="It supports the workflow. Staff review every request, the customer confirms it, and your institution decides.">
        <Compare left={AI_MAY} right={AI_NEVER} />
      </PageSection>

      <PageSection id="sensitive" kicker="Sensitive data" title="Sensitive data has hard boundaries." lede="Built into how data moves, not left to an instruction to Assisa Agent. One thing to know: on the public demo, spoken audio can reach the speech provider before private numbers are removed. In Bank Privacy Mode it never leaves the tablet.">
        <Features columns={3} items={SENSITIVE} />
      </PageSection>

      <PageSection id="sub-processors" kicker="Sub-processors" title="Who processes what." lede="A short list, named in full. In a pilot, you approve it before cloud voice goes live.">
        <Features columns={2} items={PROCESSORS} />
        <p className="fine-print">
          What each service receives from this website and the demo is set out in the <Link to="/privacy">privacy notice</Link>.
        </p>
      </PageSection>

      <PageSection kicker="Audit trail" title="Every step leaves a trace." lede="Each step records who did what and when, and staff can see who gave each value, without copying sensitive values into the log. In the prototype the trail lives in the app; for a pilot it is stored durably in your approved system.">
        <div className="audit2 rv">
          <div className="audit-log" aria-label="Example audit trail (synthetic)">
            <div className="audit-log-top"><span>Request · audit trail</span><em>Synthetic example</em></div>
            <ol>
              {AUDIT.map(([time, event], index) => (
                <li key={event} style={{ ['--i' as string]: index }}><time>{time}</time><span>{event}</span></li>
              ))}
            </ol>
          </div>
          <div className="audit-src">
            <span className="ps-kicker">What staff can see</span>
            <ul aria-label="Field sources">
              {SOURCES.map((source, index) => <li key={source} style={{ ['--i' as string]: index }}>{source}</li>)}
            </ul>
          </div>
        </div>
      </PageSection>

      <PageSection id="release" kicker="Release requirements" title="Before any real customer data." lede="Assisa Agent is a working prototype, not yet a live bank service. Each control below must be in place and tested before a pilot uses real customer data.">
        <BeingBuilt>These are requirements, not finished controls. Encryption, role-based access, and separation by organisation and branch are among them.</BeingBuilt>
        <ol className="checks">
          {CONTROLS.map((control, index) => (
            <li key={control} className="rv" style={{ ['--d' as string]: `${(index % 2) * 60}ms` }}>
              <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>{control}
            </li>
          ))}
        </ol>
        <p className="fine-print">
          These are release requirements, not implemented controls or a certification. Live use requires your institution’s
          security, privacy and legal review, an approved speech-provider and data-flow assessment, persistent audited storage,
          and technical tests before any real customer data is processed. What this website and the demo do with your own details is in
          the <Link to="/privacy">privacy notice</Link>.
        </p>
      </PageSection>

      <PageEnd
        next={{ title: 'Pilot programme', desc: 'Scope, timeline and what we measure.', to: '/pilot' }}
        title="Bring your security team."
        desc="We will walk through the data flow, the identity route and the audit trail for your workflow."
      />
    </>
  )
}
