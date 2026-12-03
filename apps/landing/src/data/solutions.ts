// Industry pages. Banking is the first pilot (PRD v1.2 §4); the other sectors are
// Phase 3 of the roadmap (§30), so their requests are illustrative, not live services.
// Every example uses synthetic data.

export type Solution = {
  slug: string
  name: string
  status: 'First pilot' | 'Planned'
  /** Short line for menus and cards. */
  blurb: string
  headline: string
  lede: string
  /** What a customer might say, in their own words. */
  said: string
  /** What Assisa Agent would turn it into (synthetic example). */
  fields: { label: string; value: string; check?: boolean }[]
  requests: { title: string; phase: string }[]
  /** What stays with the institution. */
  yours: string[]
}

export const SOLUTIONS: Solution[] = [
  {
    slug: 'banking',
    name: 'Banking',
    status: 'First pilot',
    blurb: 'Complaints and service requests at the branch',
    headline: 'Branch service without the paperwork.',
    lede: 'Customers explain the problem to a staff member in their own words. Assisa Agent builds the complaint your bank requires, the customer confirms it, and it goes into your existing complaint system.',
    said: '₦50,000 left my account yesterday and I did not authorise it.',
    fields: [
      { label: 'Complaint', value: 'Unauthorised debit' },
      { label: 'Amount', value: '₦50,000' },
      { label: 'Date', value: '27 Oct 2026', check: true },
    ],
    requests: [
      { title: 'Complaint intake, one workflow chosen with you', phase: 'First pilot' },
      { title: 'Transaction disputes', phase: 'Next' },
      { title: 'Card replacement', phase: 'Next' },
      { title: 'Account information updates', phase: 'Next' },
      { title: 'Statement requests', phase: 'Next' },
    ],
    yours: [
      'Your core banking and complaint systems',
      'KYC and identity checks, done in your approved process. A BVN or NIN is taken only where your form has that box',
      'Decisions on validity, refunds and account changes',
      'Reference numbers, issued only by your system',
    ],
  },
  {
    slug: 'insurance',
    name: 'Insurance',
    status: 'Planned',
    blurb: 'Claims and policy requests',
    headline: 'Claims that start with a conversation.',
    lede: 'A policyholder describes what happened. Assisa Agent builds the claim notification your process needs, asks only for what is missing, and the policyholder confirms it before it is sent.',
    said: 'Someone hit my car in the market car park on Saturday.',
    fields: [
      { label: 'Claim type', value: 'Motor, collision' },
      { label: 'Date', value: '24 Oct 2026', check: true },
      { label: 'Location', value: 'Market car park' },
    ],
    requests: [
      { title: 'First notification of a claim', phase: 'Planned' },
      { title: 'Policy change requests', phase: 'Planned' },
      { title: 'Beneficiary updates', phase: 'Planned' },
      { title: 'Complaint intake', phase: 'Planned' },
    ],
    yours: ['Claims assessment and payouts', 'Underwriting decisions', 'Your policy administration system'],
  },
  {
    slug: 'healthcare',
    name: 'Healthcare',
    status: 'Planned',
    blurb: 'Front-desk registration and appointments',
    headline: 'Patient registration without the clipboard.',
    lede: 'At the front desk, a patient or carer explains what they need. Assisa Agent prepares the registration or appointment request for staff to review and the patient to confirm.',
    said: 'I want to book an appointment for my mother. She is 74 and cannot read the form.',
    fields: [
      { label: 'Request', value: 'New appointment' },
      { label: 'For', value: 'Family member, 74' },
      { label: 'Help needed', value: 'Reading support' },
    ],
    requests: [
      { title: 'Front-desk registration', phase: 'Planned' },
      { title: 'Appointment requests', phase: 'Planned' },
      { title: 'Billing and payment queries', phase: 'Planned' },
      { title: 'Records-request forms', phase: 'Planned' },
    ],
    yours: ['All clinical decisions and triage', 'Patient records and consent processes', 'Billing and payment systems'],
  },
  {
    slug: 'telecom',
    name: 'Telecom',
    status: 'Planned',
    blurb: 'Billing disputes and service complaints',
    headline: 'Service complaints, sorted in one conversation.',
    lede: 'A subscriber explains the issue at a service centre. Assisa Agent turns it into the complaint or service request your team needs, confirmed by the subscriber before it is logged.',
    said: 'I was charged for data I did not use last week.',
    fields: [
      { label: 'Request', value: 'Billing dispute' },
      { label: 'Service', value: 'Mobile data' },
      { label: 'Period', value: '19–25 Oct 2026', check: true },
    ],
    requests: [
      { title: 'Billing disputes', phase: 'Planned' },
      { title: 'Service complaints', phase: 'Planned' },
      { title: 'SIM replacement requests', phase: 'Planned' },
      { title: 'Plan changes', phase: 'Planned' },
    ],
    yours: ['Your billing and CRM systems', 'SIM registration and identity checks', 'Refund and credit decisions'],
  },
  {
    slug: 'government',
    name: 'Government',
    status: 'Planned',
    blurb: 'Applications, certificates and public complaints',
    headline: 'Public services, with forms anyone can fill.',
    lede: 'A citizen explains what they need at a service counter. Assisa Agent prepares the application or request in the agency’s required format, read back for the citizen to confirm.',
    said: 'I need a copy of my birth certificate for my daughter’s school.',
    fields: [
      { label: 'Request', value: 'Certified copy' },
      { label: 'Document', value: 'Birth certificate' },
      { label: 'Purpose', value: 'School admission' },
    ],
    requests: [
      { title: 'Certificate and document requests', phase: 'Planned' },
      { title: 'Permit and licence applications', phase: 'Planned' },
      { title: 'Public complaints', phase: 'Planned' },
      { title: 'Benefit enquiries', phase: 'Planned' },
    ],
    yours: ['Eligibility decisions', 'Identity verification', 'Your case-management systems'],
  },
  {
    slug: 'utilities',
    name: 'Utilities',
    status: 'Planned',
    blurb: 'Billing disputes and fault reports',
    headline: 'Fault reports and billing disputes, in plain words.',
    lede: 'A customer explains the problem at a customer-care centre. Assisa Agent builds the fault report or billing dispute your team needs, and the customer confirms it before it is raised.',
    said: 'My bill doubled this month and nothing changed at home.',
    fields: [
      { label: 'Request', value: 'Billing dispute' },
      { label: 'Issue', value: 'Unexpected increase' },
      { label: 'Bill', value: 'October 2026', check: true },
    ],
    requests: [
      { title: 'Billing disputes', phase: 'Planned' },
      { title: 'Fault and outage reports', phase: 'Planned' },
      { title: 'New connection requests', phase: 'Planned' },
      { title: 'Meter issues', phase: 'Planned' },
    ],
    yours: ['Billing and metering systems', 'Field operations', 'Adjustment and refund decisions'],
  },
  {
    slug: 'education',
    name: 'Education',
    status: 'Planned',
    blurb: 'Admissions, fees and records',
    headline: 'Admissions help for every parent.',
    lede: 'A parent or student explains what they need at the admissions or bursary office. Assisa Agent prepares the enquiry or application for staff to review and the family to confirm.',
    said: 'I want to apply for my son but I do not understand the admission form.',
    fields: [
      { label: 'Request', value: 'New admission' },
      { label: 'Applicant', value: 'Child of caller' },
      { label: 'Help needed', value: 'Form guidance' },
    ],
    requests: [
      { title: 'Admission enquiries and applications', phase: 'Planned' },
      { title: 'Fee and payment queries', phase: 'Planned' },
      { title: 'Transcript and certificate requests', phase: 'Planned' },
    ],
    yours: ['Admission decisions', 'Student records', 'Fees and payment systems'],
  },
]

export function findSolution(slug: string) {
  return SOLUTIONS.find((solution) => solution.slug === slug)
}
