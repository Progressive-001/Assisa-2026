import { SAMPLE_FORM, SAMPLE_PAGES, sampleFormWithPidgin } from '../../../../../staff-app/src/data/sampleForm'
import { WORKFLOW } from '../../../../../staff-app/src/data/workflow'
import { linesFor } from '../../../../../staff-app/src/features/language/lines'
import { formFirstDefinition, type PageDrawing } from '../../../../../staff-app/src/features/guest/formFirstForm'

type ComplaintWording = { question?: string; simpler?: string; askFor?: string }
type ComplaintField = (typeof WORKFLOW.fields)[number]

type Placement = {
  page: number
  x: number
  y: number
  w: number
  h: number
}

const PAGE_W = 595
const PAGE_H = 842

// The first tile in the kiosk is the transaction complaint; the second is account opening.
// These are two synthetic practice forms, drawn to the same A4 page size as /try.
const complaintLayout: Record<string, Placement> = {
  customerName: { page: 0, x: 48, y: 150, w: 499, h: 34 },
  accountNumber: { page: 0, x: 48, y: 230, w: 240, h: 34 },
  phone: { page: 0, x: 310, y: 230, w: 237, h: 34 },
  email: { page: 0, x: 48, y: 310, w: 499, h: 34 },
  address: { page: 0, x: 48, y: 390, w: 499, h: 56 },
  complaintType: { page: 0, x: 48, y: 505, w: 499, h: 58 },
  txnDate: { page: 0, x: 48, y: 650, w: 240, h: 34 },
  amount: { page: 0, x: 310, y: 650, w: 237, h: 34 },
  txnType: { page: 1, x: 48, y: 150, w: 499, h: 58 },
  channel: { page: 1, x: 48, y: 260, w: 499, h: 68 },
  txnRef: { page: 1, x: 48, y: 380, w: 499, h: 34 },
  description: { page: 1, x: 48, y: 470, w: 499, h: 90 },
  resolution: { page: 1, x: 48, y: 620, w: 499, h: 58 },
}

const escapeXml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const fraction = (value: number, size: number) => +(value / size).toFixed(5)

function optionLines(options: string[]) {
  const lines: string[] = []
  let line = ''
  for (const option of options) {
    const next = line ? `${line} · ${option}` : option
    if (line && next.length > 54) {
      lines.push(line)
      line = option
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
}

function complaintPage(pageIndex: number, fields: ComplaintField[]): string {
  const pageFields = fields.filter((field) => complaintLayout[field.key]?.page === pageIndex)
  const title = pageIndex === 0 ? 'CUSTOMER AND ACCOUNT DETAILS' : 'TRANSACTION AND RESOLUTION'
  const fieldMarkup = pageFields.map((field) => {
    const place = complaintLayout[field.key]
    const label = escapeXml(field.label)
    const optionRows = field.options?.length ? optionLines(field.options) : []
    const options = optionRows.length
      ? `<text x="${place.x + 8}" y="${place.y + place.h - 6}" font-size="6.5" fill="#526078">${optionRows.map((row, index) => `<tspan x="${place.x + 8}" dy="${index === 0 ? 0 : -8}">${escapeXml(row)}</tspan>`).join('')}</text>`
      : ''
    return `<text x="${place.x}" y="${place.y - 8}" font-size="9" font-weight="700" fill="#14213d">${label.toUpperCase()}</text><rect x="${place.x}" y="${place.y}" width="${place.w}" height="${place.h}" rx="2" fill="#fff" stroke="#748198" stroke-width="1.2"/>${options}`
  }).join('')

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE_W}" height="${PAGE_H}" viewBox="0 0 ${PAGE_W} ${PAGE_H}">
    <rect width="100%" height="100%" fill="#fff"/>
    <rect x="30" y="25" width="34" height="34" rx="5" fill="#14213d"/>
    <text x="47" y="49" text-anchor="middle" font-family="Arial,sans-serif" font-size="20" font-weight="700" fill="#fff">S</text>
    <text x="76" y="39" font-family="Arial,sans-serif" font-size="15" font-weight="700" fill="#14213d">SANDBOX BANK PLC</text>
    <text x="76" y="54" font-family="Arial,sans-serif" font-size="8" fill="#526078">SYNTHETIC TRANSACTION COMPLAINT FORM</text>
    <text x="565" y="38" text-anchor="end" font-family="Arial,sans-serif" font-size="8" fill="#b42318">SYNTHETIC · NOT A REAL BANK FORM</text>
    <line x1="30" y1="72" x2="565" y2="72" stroke="#14213d" stroke-width="1.2"/>
    <text x="30" y="91" font-family="Arial,sans-serif" font-size="8" fill="#526078">Please answer each question. Made-up practice details only.</text>
    <rect x="30" y="108" width="535" height="24" rx="2" fill="#14213d"/>
    <text x="42" y="124" font-family="Arial,sans-serif" font-size="10" font-weight="700" fill="#fff">${title}</text>
    ${fieldMarkup}
    <line x1="30" y1="806" x2="565" y2="806" stroke="#d5dbe5"/>
    <text x="30" y="822" font-family="Arial,sans-serif" font-size="7" fill="#64748b">SANDBOX BANK PLC · PRACTICE FORM FOR THE ASSISA DEMO</text>
    <text x="565" y="822" text-anchor="end" font-family="Arial,sans-serif" font-size="7" fill="#64748b">PAGE ${pageIndex + 1} OF 2</text>
  </svg>`
}

/** The same /try form renderer, given the real first workflow tile as a synthetic A4 form. */
export function transactionComplaintForm() {
  const pcmQuestions = linesFor('pcm').complaintQuestions as Partial<Record<string, ComplaintWording>>
  const fields = WORKFLOW.fields.map((field) => {
    const place = complaintLayout[field.key]
    const wording = pcmQuestions[field.key]
    return {
      ...field,
      pcm: wording ? { ...field.pcm, ...wording } : field.pcm,
      place: place
        ? {
            page: place.page + 1,
            box: {
              x: fraction(place.x, PAGE_W),
              y: fraction(place.y, PAGE_H),
              w: fraction(place.w, PAGE_W),
              h: fraction(place.h, PAGE_H),
            },
          }
        : field.place,
    }
  })
  const workflow = { ...WORKFLOW, fields, pages: [{ w: PAGE_W, h: PAGE_H }, { w: PAGE_W, h: PAGE_H }] }
  const drawings: PageDrawing[] = [0, 1].map((page) => ({ kind: 'svg', svg: complaintPage(page, fields) }))
  return formFirstDefinition(workflow, drawings, { w: PAGE_W, h: PAGE_H }, { includeCustomerName: true })
}

/** The account-opening sample with the name question included, so every pass begins at its top. */
export function accountOpeningForm() {
  const drawings: PageDrawing[] = SAMPLE_PAGES.map((page) => ({ kind: 'svg', svg: page.svg }))
  return formFirstDefinition(sampleFormWithPidgin(), drawings, undefined, { includeCustomerName: true })
}

export const STAGE_ACCOUNT_FORM_ID = SAMPLE_FORM.id
export const STAGE_COMPLAINT_FORM_ID = WORKFLOW.id
