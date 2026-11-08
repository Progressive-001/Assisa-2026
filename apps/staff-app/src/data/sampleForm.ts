// A synthetic blank form: a bank's account opening form, as the reading service would describe an
// upload of it (SAMPLE_READING), and the form Assisa sets up from that (SAMPLE_FORM). Used for
// tests, practice mode and the demo. Not a real bank's form.
//
// It has what real forms have, so the rules show: the name in three boxes (asked as one full name),
// a yes/no, tick boxes, a "tick all that apply", a next of kin's details, a box for the account
// officer (the staff member fills it in), a section for the bank's own use (left out), and the boxes
// Assisa never asks about (the BVN and the card PIN, the signature and the photo), which the
// customer fills in by hand at the counter.

import { normalise, type RawField, type RawForm } from '../features/forms/normalise.ts'
import type { Workflow } from '../types.ts'

const f = (label: string, kind: RawField['kind'], more: Partial<RawField> = {}): RawField => ({
  label,
  printed_text: label,
  kind,
  who_fills: 'customer',
  sensitive: 'none',
  required: true,
  options: [],
  question: '',
  simpler: '',
  ask_for: null,
  ...more,
})

export const SAMPLE_READING: RawForm = {
  form_name: 'Account opening',
  institution: 'Sandbox Bank Plc',
  summary: 'Opening a savings or current account for a new customer.',
  readable: true,
  problems: [],
  identity_needed: false,
  identity_reason: null,
  sections: [
    {
      title: 'Personal details',
      fields: [
        f('Surname', 'name', { question: 'What is your surname?' }),
        f('First name', 'name'),
        f('Other names', 'name', { required: false }),
        f('Date of birth', 'date', { question: 'What is your date of birth?', simpler: 'When were you born? For example, 12 March 1990.' }),
        f('Gender', 'choice', { options: ['☐ Male', '☐ Female'], question: 'Are you male or female?' }),
        f('Marital status', 'choice', { required: false, options: ['Single', 'Married', 'Divorced', 'Widowed'], question: 'What is your marital status? It’s fine to skip this one.', simpler: 'Are you single or married? You can skip this.' }),
        f('State of origin', 'text', { question: 'What is your state of origin?', simpler: 'Which state are you from?' }),
        f('BVN', 'number', { sensitive: 'national_id', question: 'What is your BVN?' }),
      ],
    },
    {
      title: 'Contact details',
      fields: [
        f('Phone number', 'phone', { question: 'What is your phone number?' }),
        f('Email address', 'email', { required: false, question: 'Do you have an email address? It’s fine if you don’t.', simpler: 'Do you have an email? If yes, please tell me. If not, just say no.', ask_for: 'Great. What’s your email address?' }),
        f('Home address', 'address', { question: 'What is your home address?' }),
      ],
    },
    {
      title: 'Employment',
      fields: [
        f('Occupation', 'text', { question: 'What work do you do?', simpler: 'What is your job? For example, trader or teacher.' }),
        f('Employer', 'text', { required: false, question: 'Who do you work for? It’s fine if you work for yourself.', simpler: 'What is the name of the place you work? You can skip this.' }),
      ],
    },
    {
      title: 'The account',
      fields: [
        f('Type of account', 'choice', { options: ['Savings', 'Current'], question: 'Would you like a savings account or a current account?', simpler: 'Savings or current account?' }),
        f('Debit card', 'yes_no', { question: 'Would you like a debit card with this account?' }),
        f('E-banking services', 'multi_choice', { required: false, options: ['SMS alerts', 'Internet banking', 'Mobile app'], question: 'Which of these would you like: SMS alerts, internet banking or the mobile app?' }),
        f('Preferred card PIN', 'number', { sensitive: 'pin_password_otp', question: 'What PIN would you like for your card?' }),
        f('Account officer', 'text', { who_fills: 'bank_staff', required: false }),
      ],
    },
    {
      title: 'Next of kin',
      fields: [
        f('Next of kin’s full name', 'name', { question: 'Who is your next of kin? Please tell me their full name.', simpler: 'Who should the bank contact if something happens to you? Their full name, please.' }),
        f('Relationship', 'text', { question: 'How is your next of kin related to you?', simpler: 'Is this person your husband, wife, child, parent, brother or sister?' }),
        f('Next of kin’s phone number', 'phone', { question: 'What is your next of kin’s phone number?' }),
      ],
    },
    {
      title: 'Declaration',
      fields: [f('Customer’s signature', 'signature', { sensitive: 'signature' }), f('Passport photograph', 'photo')],
    },
    {
      title: 'For official use only',
      fields: [f('Account number', 'account', { who_fills: 'bank_only' }), f('Approved by', 'text', { who_fills: 'bank_only' })],
    },
  ],
}

const read = normalise(SAMPLE_READING, 'sample-account-opening-v1')
if (!read.ok) throw new Error('The sample form could not be set up')

export const SAMPLE_FORM: Workflow = read.form
