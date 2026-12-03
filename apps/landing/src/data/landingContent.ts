export type Step = {
  n: string
  tab: string
  tabText: string
  title: string
  body: string
  /** What Assisa Agent deliberately does not do at this step (taken from the body copy). */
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
    tabText: 'The customer speaks or types naturally, in plain words.',
    title: 'Explain, in the customer’s own words',
    body: '“₦50,000 was deducted from my account yesterday and I don’t know why.” That is enough to start, and the customer can pause, listen back, or switch to typing without restarting.',
    never: 'Make the customer start again after a pause or a switch to typing.',
  },
  {
    n: '03',
    tab: 'Extract & complete',
    tabText: 'Assisa Agent pulls out amount, date and issue; asks only what is missing.',
    title: 'Extract & complete, ask only what is missing',
    body: 'Assisa Agent pulls out the complaint type, amount, and date, and turns “yesterday” into an exact date to check. Anything unclear is asked again or entered by staff.',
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
    tab: 'Handoff & reference',
    tabText: 'An authorised person or approved integration submits it; the institution issues any reference.',
    title: 'The institution takes over, honest to the end',
    body: 'Assisa Agent prepares the confirmed request for the approved handoff. An authorised staff member or approved integration submits it through the institution’s process. Only the institution can acknowledge it or issue a reference.',
    never: 'Show Submitted before the institution acknowledges it, or show any reference but its own.',
  },
]

export type FaqGroup = 'pilot' | 'product' | 'data' | 'customers'

/** Each group is one section on the FAQ page, in this order. The Pilot page shows only "pilot". */
export const FAQ_GROUPS: { id: FaqGroup; title: string; lede: string }[] = [
  { id: 'pilot', title: 'The pilot.', lede: 'What a pilot asks of your team, and what it does not.' },
  { id: 'product', title: 'Your systems.', lede: 'How Assisa Agent fits beside what you already run.' },
  { id: 'data', title: 'Data and security.', lede: 'What Assisa Agent may do, and what it never touches.' },
  { id: 'customers', title: 'Customers and languages.', lede: 'How every customer can take part.' },
]

/**
 * All questions, each asked once. (PRD v1.2 §7, §9, §10, §14, §17, §21, §22)
 *
 * An answer is a few plain sentences, and may hold links written [words](/pilot): the FAQ gives the
 * short answer and points at the page where the fact is written in full (Security for the data rules,
 * Pilot for the plan and its numbers), so a fact is never written out twice.
 */
export const FAQS: { group: FaqGroup; q: string; a: string }[] = [
  {
    group: 'pilot',
    q: 'Can we try Assisa Agent before we commit?',
    a: 'Yes. Anyone can try the demo on this site, with made-up details. For your institution, we start with a small pilot on the forms and systems you already have. At the end, you decide to continue, change it or stop. The plan is on the [Pilot page](/pilot).',
  },
  {
    group: 'product',
    q: 'Does Assisa Agent replace our core or case-management system?',
    a: 'No. It is the entry layer at the front desk. Your workflow, case system and reference numbers stay yours. The pilot uses the handoff your institution approves: see [the four routes](/products/assisa-agent#connect).',
  },
  {
    group: 'data',
    q: 'What about national ID numbers, PINs and passwords?',
    a: 'Assisa Agent never asks for a PIN, OTP, password or card security code. It takes a BVN or NIN only where your form has that box, and keeps it away from the AI and the cloud voice. The full rules are on [Security](/security#sensitive).',
  },
  {
    group: 'pilot',
    q: 'What if we have no API ready?',
    a: 'Then the pilot does not wait for one. It starts with a printed copy of your own form, or staff entering the request into your system. A direct connection is a later step, behind the same honest submission states. See [the routes](/products/assisa-agent#connect).',
  },
  {
    group: 'product',
    q: 'What happens if the network or our system goes down?',
    a: 'Assisa Agent fails honestly. If the network or your system is down, the request stays unsubmitted and staff carry on with your existing process. Stopping a retry from creating a duplicate is being built for the pilot. “Submitted” appears only after your system acknowledges the request.',
  },
  {
    group: 'pilot',
    q: 'What does the pilot cost us in staff time?',
    a: 'About 30 minutes a week of a manager’s time while the pilot is live. Before that, approvals from your sponsor and your compliance reviewers, and training for a small group of frontline staff. The [Pilot page](/pilot) has the detail.',
  },
  {
    group: 'data',
    q: 'Does Assisa Agent decide whether a complaint is valid?',
    a: 'No. It organises the information; it never decides validity, refunds, eligibility, account changes or identity results. Staff review every request and the customer confirms it before anything is sent.',
  },
  {
    group: 'customers',
    q: 'Which languages does Assisa Agent support?',
    a: 'English comes first, and is validated in the pilot. Nigerian Pidgin is built and in testing: you can try it in the demo. Yorùbá, Igbo and Hausa are planned. Each language, Pidgin included, goes live only after native speakers test it for listening, names, numbers, dates and understanding. Text, touch and staff help are always available.',
  },
  {
    group: 'data',
    q: 'Is the customer’s voice recorded?',
    a: 'No. Assisa Agent does not keep recordings, and the conversation is not kept. On a bank’s own kiosk, listening stays on the tablet. For a pilot, cloud voice is switched on only after your institution approves it. How voice works on the demo, and who handles it, is on [Security](/security#sensitive).',
  },
  {
    group: 'data',
    q: 'Who are your sub-processors?',
    a: 'The current list is on [Security](/security#sub-processors), and we send it in writing as part of pilot due diligence. For a pilot it changes only with your approval.',
  },
  {
    group: 'pilot',
    q: 'Do we need new hardware?',
    a: 'No. Assisa Agent is a web app that runs on the laptops, desktops and tablets your branches already use. A dedicated kiosk is only considered later, if real usage shows it is needed.',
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
