export type Step = {
  n: string
  tab: string
  tabText: string
  title: string
  body: string
  /** What Assista deliberately does not do at this step (taken from the body copy). */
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
    body: 'Assista pulls out the complaint type, amount, and date, and turns “yesterday” into an exact date to check. Anything unclear is asked again or entered by staff.',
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

export const FAQS = [
  {
    q: 'Does Assista replace our core or case-management system?',
    a: 'No. Assista is the entry layer at the front desk. Your workflow, case system and reference numbers remain yours. The pilot uses the handoff your institution approves, staff-mediated entry, secure structured export, or an authorised API when your team is ready.',
  },
  {
    q: 'What about national ID numbers, PINs and passwords?',
    a: 'PINs, passwords and OTPs are never requested or stored, with a guardrail if a customer starts to say one. National ID numbers such as NIN or BVN are not collected in the conversation or sent to AI processing. If a workflow requires identity verification, the customer is routed to the institution-approved secure interface or staff-controlled process, and Assista receives only the minimum result or reference the institution approves.',
  },
  {
    q: 'What if we have no API ready?',
    a: 'Then the pilot does not wait for one. The default pilot modes include staff-mediated transfer into your existing system or an approved secure export. An API is a later step, behind the same honest submission states.',
  },
  {
    q: 'What happens if the network or our system goes down?',
    a: 'The MVP is online for submission and fails honestly: the request is shown as not submitted, duplicate submission is prevented, and staff fall back to your existing process. Assista will never show a customer a success screen your system has not acknowledged.',
  },
  {
    q: 'What does the pilot cost us in staff time?',
    a: 'A sponsor and compliance/infosec reviewers for approvals, a small group of frontline staff for training (in the 1–2 week preparation phase), and a weekly 30-minute review during the live pilot. In return the pilot measures, against your own baseline, whether assisted intake saves staff time per request.',
  },
]

export const METRICS = [
  { v: '>90%', l: 'of assisted requests completed without restarting' },
  { v: '<1%', l: 'critical-field errors after submission' },
  { v: '≥30%', l: 'less staff time per request' },
]
