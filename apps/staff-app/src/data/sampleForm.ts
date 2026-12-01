// A synthetic blank form: a bank's account opening form on two A4 pages. Drawn here, box by box,
// so practice mode has a real-looking paper form to show and fill in (SAMPLE_PAGES), described the
// way the reading service describes an upload (SAMPLE_READING, with where every box is), and set
// up by the same rules as a real upload (SAMPLE_FORM). Not a real bank's form.
//
// It has what real forms have, so the rules show: the name in three boxes (asked as one full name,
// each part written in its own box), a yes/no, tick boxes, a "tick all that apply", a next of kin's
// details, a box for the account officer (the staff member fills it in), a section for the bank's
// own use (left out), and the boxes Assisa never asks about (the BVN and the card PIN, the signature
// and the photo), which the customer fills in by hand at the counter.

import { normalise, type RawField, type RawForm } from '../features/forms/normalise.ts'
import type { Box, Workflow } from '../types.ts'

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
  page: 0,
  box: null,
  option_boxes: [],
  ...more,
})

/** How each box sits on the page: half the width, the whole width, a row of tick boxes, or a tall box. */
type Item = { field: RawField; span: 'half' | 'full' | 'ticks'; tall?: boolean }
type Section = { title: string; items: Item[]; official?: boolean; note?: string }

const half = (field: RawField, tall = false): Item => ({ field, span: 'half', tall })
const full = (field: RawField): Item => ({ field, span: 'full' })
const ticks = (field: RawField): Item => ({ field, span: 'ticks' })

const PAGES_LAYOUT: Section[][] = [
  [
    {
      title: 'Personal details',
      items: [
        half(f('Surname', 'name', { question: 'What is your surname?' })),
        half(f('First name', 'name')),
        half(f('Other names', 'name', { required: false })),
        half(f('Date of birth', 'date', { question: 'What is your date of birth?', simpler: 'When were you born? For example, 12 March 1990.' })),
        ticks(f('Gender', 'choice', { options: ['Male', 'Female'], question: 'Are you male or female?' })),
        ticks(f('Marital status', 'choice', { required: false, options: ['Single', 'Married', 'Divorced', 'Widowed'], question: 'What is your marital status? It’s fine to skip this one.', simpler: 'Are you single or married? You can skip this.' })),
        half(f('State of origin', 'text', { question: 'What is your state of origin?', simpler: 'Which state are you from?' })),
        half(f('BVN', 'number', { sensitive: 'national_id', question: 'What is your BVN?' })),
      ],
    },
    {
      title: 'Contact details',
      items: [
        half(f('Phone number', 'phone', { question: 'What is your phone number?' })),
        half(f('Email address', 'email', { required: false, question: 'Do you have an email address? It’s fine if you don’t.', simpler: 'Do you have an email? If yes, please tell me. If not, just say no.', ask_for: 'Great. What’s your email address?' })),
        full(f('Home address', 'address', { question: 'What is your home address?' })),
      ],
    },
    {
      title: 'Employment',
      items: [
        half(f('Occupation', 'text', { question: 'What work do you do?', simpler: 'What is your job? For example, trader or teacher.' })),
        half(f('Employer', 'text', { required: false, question: 'Who do you work for? It’s fine if you work for yourself.', simpler: 'What is the name of the place you work? You can skip this.' })),
      ],
    },
  ],
  [
    {
      title: 'The account',
      items: [
        ticks(f('Type of account', 'choice', { options: ['Savings', 'Current'], question: 'Would you like a savings account or a current account?', simpler: 'Savings or current account?' })),
        ticks(f('Debit card', 'yes_no', { options: ['Yes', 'No'], question: 'Would you like a debit card with this account?' })),
        ticks(f('E-banking services', 'multi_choice', { required: false, options: ['SMS alerts', 'Internet banking', 'Mobile app'], question: 'Which of these would you like: SMS alerts, internet banking or the mobile app?' })),
        half(f('Preferred card PIN', 'number', { sensitive: 'pin_password_otp', question: 'What PIN would you like for your card?' })),
        half(f('Account officer', 'text', { who_fills: 'bank_staff', required: false })),
      ],
    },
    {
      title: 'Next of kin',
      items: [
        full(f('Next of kin’s full name', 'name', { question: 'Who is your next of kin? Please tell me their full name.', simpler: 'Who should the bank contact if something happens to you? Their full name, please.' })),
        half(f('Relationship', 'text', { question: 'How is your next of kin related to you?', simpler: 'Is this person your husband, wife, child, parent, brother or sister?' })),
        half(f('Next of kin’s phone number', 'phone', { question: 'What is your next of kin’s phone number?' })),
      ],
    },
    {
      title: 'Declaration',
      note: 'I confirm that the information I have given on this form is true and complete.',
      items: [half(f('Customer’s signature', 'signature', { sensitive: 'signature' }), true), half(f('Passport photograph', 'photo'), true)],
    },
    {
      title: 'For official use only',
      official: true,
      items: [half(f('Account number', 'account', { who_fills: 'bank_only' })), half(f('Approved by', 'text', { who_fills: 'bank_only' }))],
    },
  ],
]

// ── Drawing the pages (A4 at 150 dots per inch) ──

const W = 1240
const H = 1754
const M = 80 // the page margin
const GAP = 28 // between the two columns
const COL = (W - 2 * M - GAP) / 2
const INK = '#14213d'
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const frac = (x: number, y: number, w: number, h: number): Box => ({ x: +(x / W).toFixed(4), y: +(y / H).toFixed(4), w: +(w / W).toFixed(4), h: +(h / H).toFixed(4) })

function drawPage(sections: Section[], n: number, of: number): string {
  const out: string[] = []
  const text = (x: number, y: number, s: string, size = 19, weight = 400, fill = INK) => out.push(`<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(s)}</text>`)
  const rect = (x: number, y: number, w: number, h: number, stroke = INK, fill = 'none', dash = '') => out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="1.6"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`)
  // The bank's heading.
  out.push(`<rect x="${M}" y="64" width="62" height="62" rx="10" fill="${INK}"/><text x="${M + 31}" y="107" font-size="34" font-weight="700" fill="#fff" text-anchor="middle">S</text>`)
  text(M + 80, 92, 'SANDBOX BANK PLC', 30, 700)
  text(M + 80, 122, 'Account Opening Form · Individual', 21, 400, INK)
  text(W - M, 92, `Page ${n} of ${of}`, 17, 400, INK)
  out[out.length - 1] = out[out.length - 1].replace('<text ', '<text text-anchor="end" ')
  text(W - M, 120, 'SYNTHETIC: NOT A REAL BANK FORM', 15, 700, '#b0412e')
  out[out.length - 1] = out[out.length - 1].replace('<text ', '<text text-anchor="end" ')
  if (n === 1) text(M, 178, 'Please write clearly in CAPITAL LETTERS and tick (✓) the boxes that apply.', 18, 400, INK)
  out.push(`<line x1="${M}" y1="${n === 1 ? 198 : 150}" x2="${W - M}" y2="${n === 1 ? 198 : 150}" stroke="${INK}" stroke-width="3"/>`)
  let y = n === 1 ? 226 : 178
  sections.forEach((s, si) => {
    const letter = 'ABCDEFGH'[(n === 1 ? 0 : 3) + si]
    out.push(`<rect x="${M}" y="${y}" width="${W - 2 * M}" height="40" fill="${INK}"/>`)
    text(M + 14, y + 27, `${letter}. ${s.title.toUpperCase()}`, 19, 700, '#fff')
    y += 58
    if (s.note) {
      text(M, y + 4, s.note, 18, 400, INK)
      y += 26
    }
    let col = 0
    for (const item of s.items) {
      const fld = item.field
      fld.page = n
      if (item.span === 'ticks') {
        if (col) {
          y += 86
          col = 0
        }
        text(M, y + 4, fld.label.toUpperCase() + (fld.required ? '' : '  (optional)') + (fld.kind === 'multi_choice' ? '  (tick all that apply)' : ''), 16, 700, INK)
        let x = M
        fld.option_boxes = []
        for (const o of fld.options) {
          rect(x, y + 18, 30, 30)
          text(x + 42, y + 41, o, 19)
          fld.option_boxes.push({ option: o, ...frac(x, y + 18, 30, 30) })
          x += 42 + o.length * 11 + 48
        }
        fld.box = frac(M, y + 18, x - M, 30)
        y += 74
        continue
      }
      const w = item.span === 'full' ? W - 2 * M : COL
      const x = item.span === 'full' ? M : M + col * (COL + GAP)
      const h = item.tall ? 150 : 44
      text(x, y + 4, fld.label.toUpperCase() + (fld.required || fld.who_fills !== 'customer' ? '' : '  (optional)'), 16, 700, INK)
      rect(x, y + 14, w, h, INK, s.official ? '#fff' : 'none')
      if (fld.kind === 'photo') text(x + w / 2 - 70, y + 14 + h / 2 + 6, 'Affix photograph', 17, 400, INK)
      fld.box = frac(x, y + 14, w, h)
      if (item.span === 'full' || col === 1) {
        y += h + 40
        col = 0
      } else col = 1
    }
    if (col) y += 84
    y += 14
  })
  out.push(`<text x="${W / 2}" y="${H - 50}" font-size="15" fill="${INK}" text-anchor="middle">Sandbox Bank Plc · synthetic form for the Assisa demo · RC 000000</text>`)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial, Helvetica, sans-serif"><rect width="${W}" height="${H}" fill="#fff"/>${out.join('')}</svg>`
}

/** The two pages, as SVG images, with their size. */
export const SAMPLE_PAGES = PAGES_LAYOUT.map((sections, i) => ({ svg: drawPage(sections, i + 1, PAGES_LAYOUT.length), w: W, h: H }))

export const SAMPLE_READING: RawForm = {
  form_name: 'Account opening',
  institution: 'Sandbox Bank Plc',
  summary: 'Opening a savings or current account for a new customer.',
  readable: true,
  problems: [],
  identity_needed: false,
  identity_reason: null,
  // Drawing the pages (above) has set where every box is.
  sections: PAGES_LAYOUT.flat().map((s) => ({ title: s.title, fields: s.items.map((i) => i.field) })),
}

const read = normalise(SAMPLE_READING, 'sample-account-opening-v1', SAMPLE_PAGES.map(({ w, h }) => ({ w, h })))
if (!read.ok) throw new Error('The sample form could not be set up')

export const SAMPLE_FORM: Workflow = read.form

/** The sample form's questions in Nigerian Pidgin, as the Pidgin step writes them (server/formPidgin.ts):
 *  practice mode uses these instead of calling the service. The form's own words stay as printed. */
export const SAMPLE_PIDGIN: Record<string, { question: string; simpler: string; ask_for: string | null }> = {
  customerName: { question: 'Please, wetin be your full name with your title?', simpler: 'Wetin be your full name? Include your title, like Mr, Mrs or Dr.', ask_for: null },
  dateOfBirth: { question: 'Wetin be your date of birth?', simpler: 'When dem born you? Tell me the day, the month and the year.', ask_for: null },
  gender: { question: 'You be male or female?', simpler: 'Na male or female?', ask_for: null },
  maritalStatus: { question: 'Wetin be your marital status? If you no want talk am, no wahala.', simpler: 'You be single, or you don marry? You fit skip this one.', ask_for: null },
  stateOfOrigin: { question: 'Wetin be your state of origin?', simpler: 'Which state you come from?', ask_for: null },
  phone: { question: 'Wetin be your phone number?', simpler: 'Which phone number the bank fit call you?', ask_for: null },
  email: {
    question: 'You get email address? If you no get, no wahala.',
    simpler: 'You get email? If yes, please tell me. If no, just talk say no.',
    ask_for: 'Okay. Wetin be your email address?',
  },
  address: { question: 'Wetin be your house address?', simpler: 'Where you dey live? The house number, the street and the town.', ask_for: null },
  occupation: { question: 'Wetin you dey do for work?', simpler: 'Which work you dey do? For example, trader or teacher.', ask_for: null },
  employer: { question: 'Who you dey work for? If na your own business, no wahala.', simpler: 'Wetin be the name of the place where you dey work? You fit skip this one.', ask_for: null },
  typeOfAccount: { question: 'You want Savings account or Current account?', simpler: 'Savings or Current account?', ask_for: null },
  debitCard: { question: 'You want debit card for this account?', simpler: 'You want debit card? Yes or no?', ask_for: null },
  eBankingServices: {
    question: 'Which one you want for these ones: SMS alerts, Internet banking or Mobile app?',
    simpler: 'Which one you want: SMS alerts, Internet banking or Mobile app? You fit pick more than one.',
    ask_for: null,
  },
  nextOfKinsFullName: { question: 'Who be your next of kin? Please tell me the person full name.', simpler: 'Who the bank go contact if anything happen to you? Please, the person full name.', ask_for: null },
  relationshipNextOfKin: { question: 'Wetin your next of kin be to you?', simpler: 'The person na your husband, wife, pikin, papa, mama, brother or sister?', ask_for: null },
  nextOfKinsPhoneNumber: { question: 'Wetin be your next of kin phone number?', simpler: 'Which phone number the bank fit use reach your next of kin?', ask_for: null },
}

/** A copy of the bundled sample with its already-authored Pidgin wording attached for form-first. */
export function sampleFormWithPidgin(): Workflow {
  return {
    ...SAMPLE_FORM,
    fields: SAMPLE_FORM.fields.map((field) => {
      const wording = SAMPLE_PIDGIN[field.key]
      return wording
        ? { ...field, pcm: { ...field.pcm, question: wording.question, simpler: wording.simpler, askFor: wording.ask_for ?? undefined } }
        : field
    }),
  }
}
