import type { Staff, Workflow } from '../types'

// The one MVP workflow (PRD v1.2 §4). The exact complaint type is chosen with the pilot bank;
// "unrecognised transaction" is the PRD's candidate, used here with synthetic data only.
export const WORKFLOW: Workflow = {
  id: 'txn-complaint',
  name: 'Transaction complaint',
  summary: 'A debit the customer does not recognise, a double debit, a transfer that did not arrive, or an ATM that did not pay.',
  identityRequired: true,
  identityReason: 'This complaint is about an account, so the bank needs its own identity check first.',
  fields: [
    // Asked first, so the assistant can greet the customer by name.
    { key: 'customerName', label: 'Customer name', kind: 'text', route: 'ai', required: true, critical: false, question: 'May I have your name, please?' },
    {
      key: 'complaintType',
      label: 'What happened',
      kind: 'choice',
      route: 'ai',
      required: true,
      critical: true,
      question: 'Which of these best describes what happened?',
      options: ['Unrecognised debit', 'Debited twice', 'Transfer not received', 'ATM debited, no cash', 'Something else'],
    },
    { key: 'amount', label: 'Amount', kind: 'money', route: 'ai', required: true, critical: true, question: 'Could you tell me how much money was involved?' },
    { key: 'txnDate', label: 'Transaction date', kind: 'date', route: 'ai', required: true, critical: true, question: 'And on what day did this happen?' },
    {
      key: 'channel',
      label: 'Where it happened',
      kind: 'choice',
      route: 'ai',
      required: true,
      critical: false,
      question: 'Where did the transaction take place?',
      options: ['ATM', 'POS terminal', 'Transfer', 'Mobile or online banking', 'USSD', 'Not sure'],
    },
    {
      key: 'txnRef',
      label: 'Transaction reference / session ID',
      kind: 'reference',
      route: 'ai',
      required: false,
      critical: false,
      question: 'If you have it, what is the transaction reference or session ID? It’s fine to say you don’t have one.',
    },
    {
      key: 'resolution',
      label: 'What the customer wants',
      kind: 'choice',
      route: 'ai',
      required: true,
      critical: true,
      question: 'What would you like the bank to do for you?',
      options: ['Refund or reverse it', 'Investigate and explain', 'Block my card and investigate'],
    },
    { key: 'description', label: "Customer's account", kind: 'longtext', route: 'ai', required: true, critical: false },
    { key: 'phone', label: 'Phone number', kind: 'phone', route: 'ai', required: true, critical: false, question: 'What phone number can the bank reach you on for updates?' },
    { key: 'email', label: 'Email address', kind: 'email', route: 'ai', required: false, critical: false, question: 'Do you have an email address the bank can use? It’s fine to say no.' },
    { key: 'address', label: 'Home address', kind: 'address', route: 'ai', required: true, critical: false, question: 'What is your home address?' },
    { key: 'accountNumber', label: 'Account number', kind: 'account', route: 'ai', required: true, critical: true, question: 'And lastly, what is your account number?' },
  ],
}

export const fieldDef = (key: string) => WORKFLOW.fields.find((f) => f.key === key)!

/** Below this, a critical AI-inferred value must be checked with the customer. */
export const LOW_CONFIDENCE = 0.8

// Synthetic staff for the mock sign-in. The pilot uses the bank's approved sign-in.
export const STAFF: Staff[] = [
  { id: 'aj', name: 'A. Johnson', role: 'Customer service officer', branch: 'Ikoyi Branch' },
  { id: 'tb', name: 'T. Bello', role: 'Customer service officer', branch: 'Yaba Branch' },
]

// Sample phrases for the demo, in place of live voice. All synthetic.
export const SAMPLES: { label: string; text: string }[] = [
  { label: 'Unrecognised debit', text: '₦50,000 was taken from my account yesterday at a POS and I did not authorise it. Please reverse it.' },
  { label: 'Transfer not received', text: 'I sent 12,500 naira by transfer on Monday but my sister never received it.' },
  { label: 'ATM, no cash', text: 'The ATM outside the branch did not pay me this morning, but my account was debited 20k.' },
  { label: 'Renew my card', text: 'I’m here to renew my debit card.' },
  { label: 'Contains a BVN', text: 'My BVN is 22123456789. Money left my account and I don’t know why.' },
]
