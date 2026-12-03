// The sectors on the Solutions page. Banking is the first pilot (PRD v1.2 §4) and is written out in
// full (BANKING); the other sectors are Phase 3 of the roadmap (§30), so their requests are
// illustrative, not live services. Every example uses synthetic data.

export type Solution = {
  slug: string
  name: string
  status: 'First pilot' | 'Planned'
  /** Short line for menus and cards. */
  blurb: string
  /** What a customer might say, in their own words. */
  said: string
  /** What Assisa Agent would turn it into (synthetic example). */
  fields: { label: string; value: string; check?: boolean }[]
}

/** The first pilot, in full: its section on /solutions. */
export const BANKING = {
  lede: 'Customers explain the problem to a staff member in their own words. Assisa Agent builds the complaint your bank requires, the customer confirms it, and it goes into your existing complaint system.',
  requests: [
    { title: 'Complaint intake, one workflow chosen with you', phase: 'First pilot' },
    { title: 'Account opening, already in the demo', phase: 'In the demo' },
    { title: 'Transaction disputes', phase: 'Next' },
    { title: 'Card replacement', phase: 'Next' },
    { title: 'Account information updates', phase: 'Next' },
    { title: 'Statement requests', phase: 'Next' },
  ],
  /** What stays with the institution. */
  yours: [
    'Your core banking and complaint systems',
    'KYC and identity checks, done in your approved process',
    'Decisions on validity, refunds and account changes',
    'Reference numbers, issued only by your system',
  ],
}

export const SOLUTIONS: Solution[] = [
  {
    slug: 'banking',
    name: 'Banking',
    status: 'First pilot',
    blurb: 'Complaints and service requests at the branch',
    said: '₦50,000 left my account yesterday and I did not authorise it.',
    fields: [
      { label: 'Complaint', value: 'Unauthorised debit' },
      { label: 'Amount', value: '₦50,000' },
      { label: 'Date', value: '27 Oct 2026', check: true },
    ],
  },
  {
    slug: 'insurance',
    name: 'Insurance',
    status: 'Planned',
    blurb: 'Claims and policy requests',
    said: 'Someone hit my car in the market car park on Saturday.',
    fields: [
      { label: 'Claim type', value: 'Motor, collision' },
      { label: 'Date', value: '24 Oct 2026', check: true },
      { label: 'Location', value: 'Market car park' },
    ],
  },
  {
    slug: 'healthcare',
    name: 'Healthcare',
    status: 'Planned',
    blurb: 'Front-desk registration and appointments',
    said: 'I want to book an appointment for my mother. She is 74 and cannot read the form.',
    fields: [
      { label: 'Request', value: 'New appointment' },
      { label: 'For', value: 'Family member, 74' },
      { label: 'Help needed', value: 'Reading support' },
    ],
  },
  {
    slug: 'telecom',
    name: 'Telecom',
    status: 'Planned',
    blurb: 'Billing disputes and service complaints',
    said: 'I was charged for data I did not use last week.',
    fields: [
      { label: 'Request', value: 'Billing dispute' },
      { label: 'Service', value: 'Mobile data' },
      { label: 'Period', value: '19–25 Oct 2026', check: true },
    ],
  },
  {
    slug: 'government',
    name: 'Government',
    status: 'Planned',
    blurb: 'Applications, certificates and public complaints',
    said: 'I need a copy of my birth certificate for my daughter’s school.',
    fields: [
      { label: 'Request', value: 'Certified copy' },
      { label: 'Document', value: 'Birth certificate' },
      { label: 'Purpose', value: 'School admission' },
    ],
  },
  {
    slug: 'utilities',
    name: 'Utilities',
    status: 'Planned',
    blurb: 'Billing disputes and fault reports',
    said: 'My bill doubled this month and nothing changed at home.',
    fields: [
      { label: 'Request', value: 'Billing dispute' },
      { label: 'Issue', value: 'Unexpected increase' },
      { label: 'Bill', value: 'October 2026', check: true },
    ],
  },
  {
    slug: 'education',
    name: 'Education',
    status: 'Planned',
    blurb: 'Admissions, fees and records',
    said: 'I want to apply for my son but I do not understand the admission form.',
    fields: [
      { label: 'Request', value: 'New admission' },
      { label: 'Applicant', value: 'Child of caller' },
      { label: 'Help needed', value: 'Form guidance' },
    ],
  },
]
