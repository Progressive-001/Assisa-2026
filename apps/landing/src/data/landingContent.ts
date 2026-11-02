export type Step = {
  n: string
  tab: string
  tabText: string
  title: string
  body: string
  /** What Assisa deliberately does not do at this step (taken from the body copy). */
  never: string
}

export const STEPS: Step[] = [
  {
    n: '01',
    tab: 'Verify & choose',
    tabText: 'Identity by the institution’s method; customer chooses voice, text or staff help.',
    title: 'Verify & choose, before anything is captured',
    body: 'Staff verify the customer with the institution’s existing method. The customer then chooses voice, text, touch, or staff help, and the normal process is always still available.',
    never: 'Ask for or record a PIN, OTP, or secret, or penalise a customer who declines voice.',
  },
  {
    n: '02',
    tab: 'Explain',
    tabText: 'The customer speaks or types naturally. No form, no jargon.',
    title: 'Explain, in the customer’s own words',
    body: '“₦50,000 was deducted from my account yesterday and I don’t know why.” That is enough to start, and the customer can pause, listen back, or switch to typing without restarting.',
    never: 'Ask for a PIN or password. Customers are reminded never to say one aloud.',
  },
  {
    n: '03',
    tab: 'Extract & complete',
    tabText: 'AI pulls out amount, date and issue; asks only what is missing.',
    title: 'Extract & complete, ask only what is missing',
    body: 'Assisa pulls out the complaint type, amount, and date, and turns “yesterday” into an exact date to check. Anything unclear is asked again or entered by staff.',
    never: 'Guess a low-confidence critical value and present it as fact.',
  },
  {
    n: '04',
    tab: 'Read back & confirm',
    tabText: 'The customer sees or hears exactly what will be sent, or corrects it.',
    title: 'Read back & confirm, nothing sends itself',
    body: 'The customer sees or hears a plain summary of exactly what will be sent. “Something is wrong” takes them straight back to that one answer.',
    never: 'Send anything the customer has not confirmed. Nothing sends itself.',
  },
  {
    n: '05',
    tab: 'Submit & reference',
    tabText: 'Into the existing workflow. Reference only when the institution issues it.',
    title: 'Submit & reference, honest to the end',
    body: 'The confirmed request enters the institution’s existing workflow through the approved handoff. The customer leaves with the institution’s own reference number.',
    never: 'Show Submitted before the institution acknowledges it, or show any reference but its own.',
  },
]

export type FaqGroup = 'pilot' | 'product' | 'data' | 'customers'

/** Each group is one section on the FAQ page, in this order. The Pilot page shows only "pilot". */
export const FAQ_GROUPS: { id: FaqGroup; title: string; lede: string }[] = [
  { id: 'pilot', title: 'The pilot.', lede: 'What a pilot asks of your team, and what it does not.' },
  { id: 'product', title: 'Your systems.', lede: 'How Assisa fits beside what you already run.' },
  { id: 'data', title: 'AI, data and security.', lede: 'What the AI may do, and what it never touches.' },
  { id: 'customers', title: 'Customers and languages.', lede: 'How every customer can take part.' },
]

/** All questions, each asked once. (PRD v1.2 §7, §9, §10, §14, §17, §21, §22) */
export const FAQS: { group: FaqGroup; q: string; a: string }[] = [
  {
    group: 'pilot',
    q: 'Can we try Assisa before we commit?',
    a: 'Yes. Anyone can try the demo on this site, with made-up details. For your institution, we start with a trial: one type of request in 2–3 branches, about 11 weeks, using the forms and systems you already have. At the end, you decide to continue, change it or stop.',
  },
  {
    group: 'product',
    q: 'Does Assisa replace our core or case-management system?',
    a: 'No. Assisa is the entry layer at the front desk. Your workflow, case system and reference numbers remain yours. The pilot uses the handoff your institution approves: a printed copy of your own form, staff-mediated entry, a secure structured export, or an authorised API when your team is ready.',
  },
  {
    group: 'data',
    q: 'What about national ID numbers, PINs and passwords?',
    a: 'PINs, passwords and OTPs are never requested or stored, with a guardrail if a customer starts to say one. National ID numbers such as NIN or BVN are not collected in the conversation or sent to AI processing. If a workflow requires identity verification, the customer is routed to the institution-approved secure interface or staff-controlled process, and Assisa receives only the minimum result or reference the institution approves.',
  },
  {
    group: 'pilot',
    q: 'What if we have no API ready?',
    a: 'Then the pilot does not wait for one. The default pilot modes are a printed, signed copy of your own form, staff-mediated transfer into your existing system, or an approved secure export. An API is a later step, behind the same honest submission states.',
  },
  {
    group: 'product',
    q: 'What happens if the network or our system goes down?',
    a: 'The MVP is online for submission and fails honestly: the request is shown as not submitted, duplicate submission is prevented, and staff fall back to your existing process. Assisa will never show a customer a success screen your system has not acknowledged.',
  },
  {
    group: 'pilot',
    q: 'What does the pilot cost us in staff time?',
    a: 'A sponsor and compliance/infosec reviewers for approvals, a small group of frontline staff for training (in the 1–2 week preparation phase), and a weekly 30-minute review during the live pilot. In return the pilot measures, against your own baseline, whether assisted intake saves staff time per request.',
  },
  {
    group: 'data',
    q: 'Does Assisa decide whether a complaint is valid?',
    a: 'No. AI organises the information; it never decides validity, refunds, eligibility, account changes or identity results. Staff review every request and the customer confirms it before anything is sent.',
  },
  {
    group: 'customers',
    q: 'Which languages does Assisa support?',
    a: 'English is the starting point. Nigerian Pidgin and local languages are tested with native speakers during discovery, and each one is switched on only when it meets agreed accuracy and comprehension thresholds. Until then, a staff-assisted text and touch path is always available.',
  },
  {
    group: 'data',
    q: 'Is the customer’s voice recorded?',
    a: 'Raw audio is not kept by default. Live voice is only switched on once your institution has approved the speech-processing provider, its retention terms and the data flow. If those controls cannot be met, staff-assisted text and touch is used instead.',
  },
  {
    group: 'pilot',
    q: 'Do we need new hardware?',
    a: 'No. Assisa is a web app that runs on the laptops, desktops and tablets your branches already use. A dedicated kiosk is only considered later, if real usage shows it is needed.',
  },
  {
    group: 'customers',
    q: 'What if a customer does not want to use voice?',
    a: 'They can type, tap, or simply talk to the staff member, who enters the details for them. Declining voice is never penalised, and your normal process is always still available.',
  },
]

export const METRICS = [
  { v: '>90%', l: 'of assisted requests completed without restarting' },
  { v: '<1%', l: 'critical-field errors after submission' },
  { v: '≥30%', l: 'less staff time per request' },
]
