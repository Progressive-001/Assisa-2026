// A synthetic blank form, as Assisa would set it up from an upload: a bank's account opening
// form. Used for tests, practice mode and the demo. Not a real bank's form.
//
// What it shows: the questions come in the form's own order and sections; private details follow
// the read-back policy (phone numbers said as their last 4 digits, the email and address left on
// the screen); a box for the bank's own records is for the staff member; and the boxes Assisa never
// asks about (the signature, the photo, the BVN, the card PIN) are left for the customer to fill
// in by hand at the counter.

import type { Workflow } from '../types'

export const SAMPLE_FORM: Workflow = {
  id: 'sample-account-opening-v1',
  name: 'Account opening',
  institution: 'Sandbox Bank Plc',
  summary: 'Opening a savings or current account for a new customer.',
  version: 1,
  identityRequired: false,
  identityReason: '',
  fields: [
    { key: 'customerName', label: 'Full name', kind: 'text', route: 'ai', required: true, critical: false, question: 'May I have your full name, please?', simpler: 'What is your name?' },
    { key: 'dateOfBirth', label: 'Date of birth', kind: 'date', route: 'ai', required: true, critical: true, question: 'What is your date of birth?', simpler: 'When were you born? For example, 12 March 1990.' },
    { key: 'gender', label: 'Gender', kind: 'choice', options: ['Male', 'Female'], route: 'ai', required: true, critical: false, question: 'Are you male or female?' },
    { key: 'maritalStatus', label: 'Marital status', kind: 'choice', options: ['Single', 'Married', 'Divorced', 'Widowed'], route: 'ai', required: false, critical: false, question: 'What is your marital status? It’s fine to skip this one.', simpler: 'Are you single or married? You can skip this.' },
    { key: 'stateOfOrigin', label: 'State of origin', kind: 'text', route: 'ai', required: true, critical: false, question: 'What is your state of origin?', simpler: 'Which state are you from?' },
    { key: 'phone', label: 'Phone number', kind: 'phone', route: 'ai', required: true, critical: false, spoken: 'masked', shown: 'masked', question: 'What is your phone number?' },
    { key: 'email', label: 'Email address', kind: 'email', route: 'ai', required: false, critical: false, spoken: 'omit', shown: 'masked', question: 'Do you have an email address? It’s fine if you don’t.', askFor: 'Great. What’s your email address?', simpler: 'Do you have an email? If yes, please tell me. If not, just say no.' },
    { key: 'address', label: 'Home address', kind: 'address', route: 'ai', required: true, critical: false, spoken: 'omit', shown: 'masked', question: 'What is your home address?' },
    { key: 'occupation', label: 'Occupation', kind: 'text', route: 'ai', required: true, critical: false, question: 'What work do you do?', simpler: 'What is your job? For example, trader or teacher.' },
    { key: 'employer', label: 'Employer’s name', kind: 'text', route: 'ai', required: false, critical: false, question: 'Who do you work for? It’s fine if you work for yourself.', simpler: 'What is the name of the place you work? You can skip this.' },
    { key: 'accountType', label: 'Type of account', kind: 'choice', options: ['Savings', 'Current'], route: 'ai', required: true, critical: false, question: 'Would you like a savings account or a current account?', simpler: 'Savings or current account?' },
    { key: 'nextOfKin', label: 'Next of kin’s full name', kind: 'text', route: 'ai', required: true, critical: false, question: 'Who is your next of kin? Please tell me their full name.', simpler: 'Who should the bank contact if something happens to you? Their full name, please.' },
    { key: 'nextOfKinPhone', label: 'Next of kin’s phone number', kind: 'phone', route: 'ai', required: true, critical: false, spoken: 'masked', shown: 'masked', question: 'What is your next of kin’s phone number?' },
    { key: 'accountOfficer', label: 'Account officer', kind: 'text', route: 'staff-only', required: false, critical: false },
  ],
  sections: [
    { title: 'Personal details', keys: ['customerName', 'dateOfBirth', 'gender', 'maritalStatus', 'stateOfOrigin'] },
    { title: 'Contact details', keys: ['phone', 'email', 'address'] },
    { title: 'Work', keys: ['occupation', 'employer'] },
    { title: 'The account', keys: ['accountType'] },
    { title: 'Next of kin', keys: ['nextOfKin', 'nextOfKinPhone'] },
    { title: 'For the bank', keys: ['accountOfficer'] },
  ],
  handwritten: ['Customer’s signature', 'Passport photograph', 'BVN', 'Debit card PIN'],
}
