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
//
// The sheet is drawn the way a Nigerian bank prints one: a masthead with the bank's mark, its RC
// number and the form's own code; dark numbered section bars; small-print labels above ruled boxes;
// the KYC notice in small print; and, on the last page, the hatched "for bank use only" block.
// Everything is measured in page units (1240 x 1754), and the answer boxes it leaves behind are
// recorded as fractions of the page, so what gets written later lands where the line is.

const W = 1240
const H = 1754
const M = 80 // the page margin
const GAP = 28 // between the two columns
const COL = (W - 2 * M - GAP) / 2
const PRESS = '#1F2937' // the printed ink: near-black, cool
const FAINT = '#5B6472' // small print
const LINE = '#8B95A3' // the rule round a box
const CLAY = '#D97757' // the section number's block
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** Small print, broken into lines that fit the box it sits in (by characters, roughly). */
function wrap(s: string, per: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const w of s.split(' ')) {
    if ((line + ' ' + w).trim().length > per) {
      lines.push(line.trim())
      line = w
    } else line = `${line} ${w}`
  }
  if (line.trim()) lines.push(line.trim())
  return lines
}
const frac = (x: number, y: number, w: number, h: number): Box => ({ x: +(x / W).toFixed(4), y: +(y / H).toFixed(4), w: +(w / W).toFixed(4), h: +(h / H).toFixed(4) })

/** The bank's mark: a filled square with its initial, as on its stationery. */
const MARK = 'S'
const BANK = 'SANDBOX BANK PLC'

function drawPage(sections: Section[], n: number, of: number): string {
  const out: string[] = []
  const text = (x: number, y: number, s: string, size = 19, weight = 400, fill = PRESS, anchor = '') =>
    out.push(`<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}"${anchor ? ` text-anchor="${anchor}"` : ''}>${esc(s)}</text>`)
  /** A letter-spaced line, the way a form prints its labels. */
  const caps = (x: number, y: number, s: string, size = 17, fill = PRESS, anchor = '') =>
    out.push(`<text x="${x}" y="${y}" font-size="${size}" font-weight="700" fill="${fill}" letter-spacing="1.1"${anchor ? ` text-anchor="${anchor}"` : ''}>${esc(s.toUpperCase())}</text>`)
  const rect = (x: number, y: number, w: number, h: number, stroke = LINE, fill = '#fff', width = 1.6, dash = '') =>
    out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`)

  // ── The masthead ──
  if (n === 1) {
    out.push(`<rect x="${M}" y="60" width="58" height="58" rx="3" fill="${PRESS}"/><text x="${M + 29}" y="99" font-size="32" font-weight="700" fill="#fff" text-anchor="middle">${MARK}</text>`)
    text(M + 74, 86, BANK, 30, 700)
    text(M + 74, 112, 'RC 482910 · Licensed & Regulated by the Central Bank of Nigeria', 15, 400, FAINT)
    out.push(`<rect x="${W - M - 236}" y="58" width="236" height="30" fill="${PRESS}"/>`)
    text(W - M - 118, 79, 'FORM SBB-AO-01', 16, 700, '#fff', 'middle')
    text(W - M, 116, 'PERSONAL ACCOUNT OPENING FORM', 21, 700, PRESS, 'end')
    text(W - M, 136, 'Complete in blue or black ink', 14, 400, FAINT, 'end')
    // The rule under the masthead: two weights, as a bank rules its stationery.
    out.push(`<line x1="${M}" y1="156" x2="${W - M}" y2="156" stroke="${PRESS}" stroke-width="2.6"/>`)
    out.push(`<line x1="${M}" y1="161" x2="${W - M}" y2="161" stroke="${PRESS}" stroke-width="0.9"/>`)
  } else {
    text(M, 82, `${BANK} — PERSONAL ACCOUNT OPENING FORM (CONT'D)`, 17, 700, PRESS)
    text(W - M, 82, 'FORM SBB-AO-01 · PAGE 2', 14, 700, FAINT, 'end')
    out.push(`<line x1="${M}" y1="96" x2="${W - M}" y2="96" stroke="${PRESS}" stroke-width="2.2"/>`)
  }

  const airy = n === 1 ? 1.34 : 1
  let y = n === 1 ? 182 : 118
  // A numbered section bar: the number in its own block, then the section's name on a dark rule.
  const bar = (num: number, title: string) => {
    out.push(`<rect x="${M}" y="${y}" width="${W - 2 * M}" height="30" fill="${PRESS}"/>`)
    out.push(`<rect x="${M}" y="${y}" width="34" height="30" fill="${CLAY}"/>`)
    text(M + 17, y + 21, String(num).padStart(2, '0'), 16, 700, '#fff', 'middle')
    out.push(`<text x="${M + 46}" y="${y + 21}" font-size="15" font-weight="700" fill="#fff" letter-spacing="1.4">${esc(title.toUpperCase())}</text>`)
    y += 42
  }

  sections.forEach((s, si) => {
    if (s.official) {
      // The bank's own block: grey, hatched, and marked as not the customer's to fill.
      // The block is hatched, the way stationers rule the part that is not the customer's.
      out.push(`<pattern id="use-hatch-${n}" width="10" height="10" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse"><line x1="0" y1="0" x2="0" y2="10" stroke="${FAINT}" stroke-width="1.1"/></pattern>`)
      out.push(`<rect x="${M}" y="${y}" width="${W - 2 * M}" height="${y + 42 > H ? 0 : 30}" fill="#F6F5F0" stroke="${LINE}" stroke-width="1.2"/>`)
      out.push(`<rect x="${M}" y="${y}" width="${W - 2 * M}" height="30" fill="url(#use-hatch-${n})" opacity="0.18"/>`)
      text(M + 12, y + 21, `${'ABCDEFGH'[(n === 1 ? 0 : 3) + si]}. ${s.title.toUpperCase()}`, 15, 700, PRESS)
      text(W - M - 12, y + 21, 'DO NOT WRITE HERE', 13, 700, FAINT, 'end')
      y += 42
    } else {
      bar((n === 1 ? 0 : 3) + si + 1, `${s.title}`)
    }
    if (s.note) {
      text(M, y + 4, s.note, 17, 400, FAINT)
      y += 26
    }
    let col = 0
    for (const item of s.items) {
      const fld = item.field
      fld.page = n
      if (item.span === 'ticks') {
        if (col) {
          y += Math.round(90 * airy)
          col = 0
        }
        caps(M, y + 4, fld.label + (fld.required ? '' : ' (optional)') + (fld.kind === 'multi_choice' ? ' · tick all that apply' : ''), 16, PRESS)
        let x = M
        fld.option_boxes = []
        for (const o of fld.options) {
          rect(x, y + 18, 24, 24, LINE, '#fff', 1.5)
          text(x + 34, y + 37, o, 19, 400, PRESS)
          fld.option_boxes.push({ option: o, ...frac(x, y + 18, 24, 24) })
          x += 34 + o.length * 10.4 + 44
        }
        fld.box = frac(M, y + 18, x - M, 24)
        y += Math.round(82 * airy)
        continue
      }
      const w = item.span === 'full' ? W - 2 * M : COL
      const x = item.span === 'full' ? M : M + col * (COL + GAP)
      const h = item.tall ? 170 : Math.round(58 * (n === 1 ? 1.16 : 1))
      caps(x, y + 4, fld.label + (fld.required || fld.who_fills !== 'customer' ? '' : ' · optional'), 15, s.official ? FAINT : PRESS)
      rect(x, y + 14, w, h, s.official ? LINE : PRESS, s.official ? '#F6F6F4' : '#fff', s.official ? 1.1 : 1.5)
      if (fld.kind === 'photo') text(x + w / 2, y + 14 + h / 2 + 6, 'Affix photograph', 16, 400, '#8A91A0', 'middle')
      if (fld.kind === 'signature') out.push(`<line x1="${x + 18}" y1="${y + 14 + h - 22}" x2="${x + w - 18}" y2="${y + 14 + h - 22}" stroke="${LINE}" stroke-width="1.2"/>`)
      fld.box = frac(x, y + 14, w, h)
      if (item.span === 'full' || col === 1) {
        y += h + Math.round(54 * airy)
        col = 0
      } else col = 1
    }
    if (col) y += Math.round(100 * airy)
    y += Math.round(26 * airy)
  })

  // The small print at the foot of the page: what the bank must tell the customer before they sign.
  // Page one carries the KYC reminder; the last page carries the data-protection notice the customer
  // agrees to by signing. Both sit clear of the page's own numbering.
  const footTop = H - 208
  if (n === 1) {
    out.push(`<rect x="${M}" y="${footTop}" width="${W - 2 * M}" height="76" fill="#fff" stroke="#CBD5E1" stroke-width="1.2"/>`)
    text(M + 12, footTop + 20, 'KYC NOTICE', 12.5, 700, PRESS)
    wrap('Please ensure your name and date of birth match your Bank Verification Number (BVN) and your government-issued identification. Utility bill verification may be requested for Tier 3 accounts.', 150)
      .slice(0, 3)
      .forEach((line, i) => text(M + 12, footTop + 38 + i * 16, line, 12.5, 400, FAINT))
  } else {
    out.push(`<rect x="${M}" y="${footTop}" width="${W - 2 * M}" height="92" fill="#fff" stroke="${LINE}" stroke-width="1.2"/>`)
    text(M + 12, footTop + 21, 'DATA PROTECTION & CUSTOMER DECLARATION (NDPA 2023)', 12.5, 700, PRESS)
    wrap('Sandbox Bank Plc processes your personal information to open and operate this account, to verify your identity against CBN and NIBSS registries, and to meet anti-money-laundering obligations. Your conversation with Assisa is never stored, and your BVN is never read aloud.', 158)
      .slice(0, 3)
      .forEach((line, i) => text(M + 12, footTop + 40 + i * 16, line, 12.5, 400, FAINT))
  }
  out.push(`<line x1="${M}" y1="${H - 96}" x2="${W - M}" y2="${H - 96}" stroke="${LINE}" stroke-width="1"/>`)
  text(M, H - 70, `${BANK} · PERSONAL ACCOUNT OPENING FORM`, 13, 400, FAINT)
  text(W - M, H - 70, `PAGE ${n} OF ${of} · FORM SBB-AO-01`, 13, 400, FAINT, 'end')
  text(W - M, H - 50, 'SYNTHETIC: NOT A REAL BANK FORM', 13, 700, '#B0412E', 'end')

  // The page's edge: a fine rule inside the sheet, as every form has.
  out.push(`<rect x="26" y="26" width="${W - 52}" height="${H - 52}" fill="none" stroke="rgba(139,149,163,0.30)" stroke-width="1"/>`)
  // Paper: a faint fibre, never a colour. Turbulence at a low opacity multiplies into the white.
  out.push(
    `<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="${W}" height="${H}" filter="url(#grain)" opacity="0.05" style="mix-blend-mode:multiply"/>`,
  )
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif"><rect width="${W}" height="${H}" fill="#FCFBF7"/>${out.join('')}</svg>`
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
