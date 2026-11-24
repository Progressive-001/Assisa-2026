import type { Staff, Workflow } from '../types.ts'

// The one MVP workflow (PRD v1.2 §4). The exact complaint type is chosen with the pilot bank;
// "unrecognised transaction" is the PRD's candidate, used here with synthetic data only.
export const WORKFLOW: Workflow = {
  id: 'txn-complaint',
  name: 'Transaction complaint',
  summary: 'A debit the customer does not recognise, a double debit, a transfer that did not arrive, or an ATM that did not pay.',
  identityRequired: true,
  identityReason: 'This complaint is about an account, so the bank needs its own identity check first.',
  fields: [
    // The paper form's own order, box by box from the top (ui/organisms/BankForm.tsx), so the form
    // fills from the top down as Assisa asks. A. Customer details: the name first, so she can greet
    // the customer by name.
    { key: 'customerName', simpler: 'What is your name?', label: 'Customer name', kind: 'text', route: 'ai', required: true, critical: false, question: 'May I know your name, please?' },
    { key: 'accountNumber', shown: 'masked', simpler: 'What is your bank account number? It has 10 digits.', spoken: 'masked', label: 'Account number', kind: 'account', route: 'ai', required: true, critical: true, question: 'What’s your account number?' },
    { key: 'phone', shown: 'masked', simpler: 'Which phone number can the bank call you on?', spoken: 'masked', label: 'Phone number', kind: 'phone', route: 'ai', required: true, critical: false, question: 'What’s the best phone number to reach you on, for updates?' },
    { key: 'email', spoken: 'omit', shown: 'masked', askFor: 'Great. What’s your email address?', simpler: 'Do you have an email? If yes, please tell me. If not, just say no.', label: 'Email address', kind: 'email', route: 'ai', required: false, critical: false, question: 'Do you have an email address we can use? It’s fine if you don’t.' },
    { key: 'address', shown: 'masked', simpler: 'Where do you live? The house number, the street and the town.', spoken: 'omit', label: 'Home address', kind: 'address', route: 'ai', required: true, critical: false, question: 'And what’s your home address?' },
    // B. Complaint details.
    {
      key: 'complaintType', simpler: 'What went wrong? For example, money left your account but didn’t get there.',
      label: 'What happened',
      kind: 'choice',
      route: 'ai',
      required: true,
      critical: true,
      question: 'Okay, which of these best describes what happened?',
      // "Someone tricked me" is a scam: somebody talked the customer into sending the money, or got
      // their details. It used to fall through to "Something else", which is the one complaint type
      // Assisa does not look into — so the visitor who took the trouble to describe their own
      // situation got the one path where the demo does nothing. A bank's form has this line too.
      options: ['Unrecognised debit', 'Debited twice', 'Transfer not received', 'ATM debited, no cash', 'Someone tricked me (scam)', 'Something else'],
    },
    { key: 'txnDate', simpler: 'What day was it? For example, yesterday, or last Monday.', label: 'Transaction date', kind: 'date', route: 'ai', required: true, critical: true, question: 'And when did this happen?' },
    { key: 'amount', simpler: 'How much money was it, in naira?', label: 'Amount', kind: 'money', route: 'ai', required: true, critical: true, question: 'How much money was involved?' },
    { key: 'txnType', label: 'Type of transaction', kind: 'choice', route: 'ai', required: true, critical: false, question: 'Was it a transfer, a card payment, an ATM withdrawal, a bill or airtime payment, or something else?', simpler: 'What kind of transaction was it? A transfer, a card payment, an ATM withdrawal, a bill or airtime payment, or something else?', options: ['Transfer', 'Card payment', 'ATM withdrawal', 'Bill or airtime payment', 'Other'] },
    {
      key: 'channel', simpler: 'Did it happen on the mobile app, on internet banking, with a USSD code, at an ATM, at a POS machine, or at a branch?',
      label: 'Where it happened',
      kind: 'choice',
      route: 'ai',
      required: true,
      critical: false,
      question: 'Where did the transaction happen?',
      options: ['Mobile app', 'Internet banking', 'USSD', 'ATM', 'POS terminal', 'Branch', 'Not sure'],
    },
    {
      key: 'txnRef', askFor: 'Great. Please read it out to me. It’s on your receipt or alert, letters and numbers.', simpler: 'Did you get a receipt or a text alert with a reference number? If yes, please read it out. If not, just say no.',
      label: 'Transaction reference / session ID',
      kind: 'reference',
      route: 'ai',
      required: false,
      critical: false,
      question: 'Do you have the transaction reference or session ID? It’s okay if you don’t.',
    },
    { key: 'description', label: "What happened, in the customer's words", kind: 'longtext', route: 'ai', required: true, critical: false },
    // C. What the customer would like: the last question.
    {
      key: 'resolution', simpler: 'What should the bank do? Give your money back, find out what happened, or block your card?',
      label: 'What the customer wants',
      kind: 'choice',
      route: 'ai',
      required: true,
      critical: true,
      question: 'Finally, what would you like the bank to do for you?',
      options: ['Refund or reverse it', 'Investigate and explain', 'Block my card and investigate'],
    },
  ],
}

export const fieldDef = (key: string) => WORKFLOW.fields.find((f) => f.key === key)!

/** Below this, a critical AI-inferred value must be checked with the customer. */
export const LOW_CONFIDENCE = 0.8

// Synthetic staff for the demo sign-in, used only when the server has no staff accounts (a laptop,
// the demo deployment). A pilot signs in with staff accounts (server/staffAuth.ts), and later with
// the bank's own sign-in.
export const STAFF: Staff[] = [
  { id: 'aj', name: 'A. Johnson', role: 'Customer service officer', branch: 'Ikoyi Branch', access: 'staff' },
  { id: 'tb', name: 'T. Bello', role: 'Customer service officer', branch: 'Yaba Branch', access: 'staff' },
  // A manager sees every branch, and approves what is above the staff limit (features/case/approvalLimit.ts).
  { id: 'fo', name: 'F. Okafor', role: 'Branch manager', branch: 'Ikoyi Branch', access: 'manager' },
]

// Sample phrases for the demo, in place of live voice. All synthetic.
export const SAMPLES: { label: string; text: string }[] = [
  { label: 'Unrecognised debit', text: '₦50,000 was taken from my account yesterday at a POS and I did not authorise it. Please reverse it.' },
  { label: 'Transfer not received', text: 'I sent 12,500 naira by transfer on Monday but my sister never received it.' },
  { label: 'ATM, no cash', text: 'The ATM outside the branch did not pay me this morning, but my account was debited 20k.' },
  { label: 'Renew my card', text: 'I’m here to renew my debit card.' },
  { label: 'Contains a BVN', text: 'My BVN is 22123456789. Money left my account and I don’t know why.' },
]

/** The final review card's order, row by row in two columns:
 *  Customer name | What happened; Amount | Transaction date; Type of transaction | Where it happened;
 *  Transaction reference / session ID | What the customer wants; Phone number | Email address;
 *  Home address | Account number. */
export const REVIEW_ORDER = ['customerName', 'complaintType', 'amount', 'txnDate', 'txnType', 'channel', 'txnRef', 'resolution', 'phone', 'email', 'address', 'accountNumber']
