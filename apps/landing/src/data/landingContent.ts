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
    never: 'Ask for a PIN or password. Customers are reminded never to say one aloud.',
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

/** All questions, each asked once. (PRD v1.2 §7, §9, §10, §14, §17, §21, §22) */
export const FAQS: { group: FaqGroup; q: string; a: string }[] = [
  {
    group: 'pilot',
    q: 'Can we try Assisa Agent before we commit?',
    a: 'Yes. Anyone can try the demo on this site, with made-up details. For your institution, we start with a trial: one type of request in 2–3 branches, about 11 weeks, using the forms and systems you already have. At the end, you decide to continue, change it or stop.',
  },
  {
    group: 'product',
    q: 'Does Assisa Agent replace our core or case-management system?',
    a: 'No. It is the entry layer at the front desk. Your workflow, case system and reference numbers remain yours. The pilot uses the handoff your institution approves: a printed copy of your own form, staff-mediated entry, a secure structured export, or an authorised API when your team is ready.',
  },
  {
    group: 'data',
    q: 'What about national ID numbers, PINs and passwords?',
    a: 'Assisa Agent always refuses PINs, OTPs, passwords and card security codes. If a customer starts to share one, it is removed before the text is read, and they are gently warned. A BVN or NIN is taken only when your form has that box. It is typed by default, masked, never sent to the AI or the cloud voice, and read back as “ending 1234”. The customer can give it to staff instead. Identity checks stay in your own approved process, with your staff.',
  },
  {
    group: 'pilot',
    q: 'What if we have no API ready?',
    a: 'Then the pilot does not wait for one. The default pilot modes are a printed, signed copy of your own form, staff-mediated transfer into your existing system, or an approved secure export. An API is a later step, behind the same honest submission states.',
  },
  {
    group: 'product',
    q: 'What happens if the network or our system goes down?',
    a: 'Assisa Agent fails honestly. If the network or your system is down, the request stays unsubmitted, nothing is sent twice, and staff carry on with your existing process. “Submitted” appears only after your system acknowledges the request.',
  },
  {
    group: 'pilot',
    q: 'What does the pilot cost us in staff time?',
    a: 'A sponsor and compliance/infosec reviewers for approvals, a small group of frontline staff for training (in the 1–2 week preparation phase), and a weekly 30-minute review during the live pilot. In return the pilot measures, against your own baseline, whether assisted intake saves staff time per request.',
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
    a: 'Assisa Agent does not keep recordings, and the conversation is not kept. Listening is hands-free: there is no tap to talk, and the customer can interrupt Assisa. On a bank’s signed-in kiosk (Bank Privacy Mode), listening happens on the tablet itself, and no audio leaves it. To be understood, only a sentence with the personal details taken out may be sent. On the public demo, listening happens on the visitor’s device when it can handle it (English). Otherwise the voice is sent to OpenAI to be understood, and Pidgin uses the cloud. For a pilot, cloud voice is switched on only after your institution approves the speech provider, the cross-border data flow and its retention terms. Until then, customers use text, touch or staff help, and Bank Privacy Mode keeps listening on the tablet.',
  },
  {
    group: 'data',
    q: 'Who are your sub-processors?',
    a: 'The current list is on our security page and in the privacy notice, and we send it in writing as part of pilot due diligence. For a pilot it changes only with your approval.',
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
