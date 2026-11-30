// The Meridian A4 form, as the paper it is: two pages drawn here, box by box, at A4 proportions,
// and described the way the reading service describes an upload (MERIDIAN_READING, with where every
// box is), so it is set up by the same rules as any form a bank has uploaded.
//
// This is the form from the agent deployment (assisa-form-first): Personal Account Opening Form
// FORM MTB-AO-01, Meridian Trust Bank PLC, 6 sections, 37 boxes, drawn to the deployment's own
// coordinates (595 × 842 units a page). It is a prototype form for a prototype bank, not a real
// bank's paper. It goes in the demo's tiles beside the complaint and Sandbox Bank's example form,
// so a visitor can watch Assisa fill in a real-looking A4 account opening form.
//
// The drawing and the description are built from one list (MERIDIAN_LAYOUT), so a box cannot be
// drawn in one place and filled in another.

import { normalise, type RawField, type RawForm } from '../features/forms/normalise.ts'
import type { Layout, Spot } from '../features/forms/layout.ts'
import type { Box, Workflow } from '../types.ts'

// ── The page ──

/** The deployment's page: A4 at 595 × 842 units, laid out in those units. */
const PAGE_W = 595
const PAGE_H = 842
/** The pages kept as images are drawn at 2× those units, sharp enough for a tablet. */
const SCALE = 2
const W = PAGE_W * SCALE
const H = PAGE_H * SCALE

const INK = '#1F2937'
const MUTED = '#5B6472'
const RULE = '#8B95A3'
const FAINT = '#CBD5E1'
const PAPER = '#FCFBF7'
const SANS = 'Arial, Helvetica, sans-serif'
const NARROW = "'Arial Narrow', Arial, Helvetica, sans-serif"

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** A rectangle in the deployment's units, as fractions of the page (the form model's own units). */
const frac = (x: number, y: number, w: number, h: number): Box => ({
  x: +(x / PAGE_W).toFixed(4),
  y: +(y / PAGE_H).toFixed(4),
  w: +(w / PAGE_W).toFixed(4),
  h: +(h / PAGE_H).toFixed(4),
})

// ── The boxes, in the deployment's own units ──

type Kind = 'text' | 'textarea' | 'cells' | 'tick' | 'signature'
type Box0 = { x: number; y: number; w: number; h: number; cells?: number; amount?: boolean }

/** One thing written on the form: a box for a detail, or a square for an option. */
type Item =
  | { kind: Exclude<Kind, 'tick'>; label: string; on: Box0 }
  | { kind: 'tick'; label: string; option: string; on: Box0 }

/** A section: its bar on the page, then what is under it. */
type Section = { n: number; title: string; top: number; items: Item[] }

/** Where each option's square is, and its words. */
const TICKS: Record<string, { option: string; box: Box0 }[]> = {
  accountType: [
    { option: 'Savings Account', box: { x: 34, y: 129, w: 16, h: 16 } },
    { option: 'Current Account', box: { x: 164, y: 129, w: 16, h: 16 } },
    { option: 'Domiciliary (USD)', box: { x: 294, y: 129, w: 16, h: 16 } },
    { option: 'Youth / Student', box: { x: 432, y: 129, w: 16, h: 16 } },
  ],
  title: [
    { option: 'Mr', box: { x: 34, y: 204, w: 15, h: 15 } },
    { option: 'Mrs', box: { x: 96, y: 204, w: 15, h: 15 } },
    { option: 'Ms', box: { x: 164, y: 204, w: 15, h: 15 } },
    { option: 'Dr', box: { x: 226, y: 204, w: 15, h: 15 } },
    { option: 'Chief', box: { x: 288, y: 204, w: 15, h: 15 } },
  ],
  idType: [
    { option: 'National ID (NIN)', box: { x: 34, y: 414, w: 15, h: 15 } },
    { option: "Int'l Passport", box: { x: 164, y: 414, w: 15, h: 15 } },
    { option: "Driver's Licence", box: { x: 294, y: 414, w: 15, h: 15 } },
    { option: "Voter's Card", box: { x: 432, y: 414, w: 15, h: 15 } },
  ],
  incomeBand: [
    { option: 'Under ₦150,000', box: { x: 34, y: 166, w: 15, h: 15 } },
    { option: '₦150k – ₦500k', box: { x: 164, y: 166, w: 15, h: 15 } },
    { option: '₦500k – ₦1.5M', box: { x: 294, y: 166, w: 15, h: 15 } },
    { option: 'Above ₦1.5M', box: { x: 432, y: 166, w: 15, h: 15 } },
  ],
  services: [
    { option: 'Debit Card (Mastercard)', box: { x: 34, y: 258, w: 15, h: 15 } },
    { option: 'Mobile Banking App', box: { x: 214, y: 258, w: 15, h: 15 } },
    { option: 'SMS Transaction Alerts', box: { x: 394, y: 258, w: 15, h: 15 } },
    { option: 'Cheque Book', box: { x: 34, y: 290, w: 15, h: 15 } },
    { option: 'USSD Banking (*822#)', box: { x: 214, y: 290, w: 15, h: 15 } },
  ],
}

/** A row of letter cells: one box each, sharing their walls, as the drawing prints them. */
const cellRow = (x: number, y: number, w: number, h: number, count: number): Box0 => ({ x, y, w, h, cells: count })

/** Every word printed on the page that names a box, and the box itself. */
const LABELS: { page: 1 | 2; text: string; sub?: string; x: number; y: number }[] = [
  // Page 1
  { page: 1, text: 'Title', sub: '(Tick one)', x: 34, y: 191 },
  { page: 1, text: 'Surname / Family Name', x: 34, y: 230 },
  { page: 1, text: 'First Name', x: 304, y: 230 },
  { page: 1, text: 'Other / Middle Names', x: 34, y: 284 },
  { page: 1, text: 'Date of Birth', sub: '(DD / MM / YYYY)', x: 304, y: 284 },
  { page: 1, text: 'Bank Verification Number (BVN)', sub: '· 11 digits · Private (never spoken aloud)', x: 34, y: 342 },
  { page: 1, text: 'Means of Identification', sub: '(Tick one)', x: 34, y: 399 },
  { page: 1, text: 'Identification Document Number', x: 34, y: 438 },
  // Page 1, section 3
  { page: 1, text: 'Mobile Phone Number', sub: '(11 digits)', x: 34, y: 526 },
  { page: 1, text: 'Email Address', x: 346, y: 526 },
  { page: 1, text: 'Residential Street Address', sub: '(No P.O. Box)', x: 34, y: 584 },
  { page: 1, text: 'City / Local Government Area', x: 34, y: 674 },
  { page: 1, text: 'State of Residence', x: 304, y: 674 },
  // Page 2
  { page: 2, text: 'Occupation / Employer Name', x: 34, y: 88 },
  { page: 2, text: 'Opening Deposit Amount', sub: '· Naira', x: 358, y: 88 },
  { page: 2, text: 'Estimated Monthly Income Band', sub: '(Tick one)', x: 34, y: 149 },
  { page: 2, text: 'Customer Signature', x: 34, y: 458 },
  { page: 2, text: 'Date Signed', sub: '(DD / MM / YYYY)', x: 336, y: 480 },
]

/** The printed words on each page, where they are: the reading service reads these off the page, and
 *  normalise puts each box in its place from them (features/forms/layout.ts). */
function printedWords(n: 1 | 2): { text: string; box: Box }[] {
  const of = (text: string, x: number, y: number) => ({ text, box: frac(x, y - 7, Math.min(text.length * 4.6, 400), 10) })
  const labels = LABELS.filter((l) => l.page === n).map((l) => of(l.text, l.x, l.y))
  // Each tick option's own words, printed after its square: how a tick square is found on the page.
  const options = LAYOUT.find((p) => p.n === n)!.sections.flatMap((s) =>
    s.items.filter((i) => i.kind === 'tick').map((i) => of(i.kind === 'tick' ? i.option : '', i.kind === 'tick' ? i.on.x + i.on.w + 8 : 0, i.on.y + i.on.h - 3)),
  )
  return [...labels, ...options]
}

/** The form, page by page: its section bars, and every box under them. */
const LAYOUT: { n: number; sections: Section[] }[] = [
  {
    n: 1,
    sections: [
      {
        n: 1,
        title: 'Account Type (Tick One)',
        top: 94,
        items: TICKS.accountType.map((t) => ({ kind: 'tick' as const, label: t.option, option: t.option, on: t.box })),
      },
      {
        n: 2,
        title: 'Personal Details & Verification',
        top: 166,
        items: [
          ...TICKS.title.map((t) => ({ kind: 'tick' as const, label: `Title: ${t.option}`, option: t.option, on: t.box })),
          { kind: 'text', label: 'Surname / Family Name', on: { x: 34, y: 244, w: 254, h: 30 } },
          { kind: 'text', label: 'First Name', on: { x: 304, y: 244, w: 257, h: 30 } },
          { kind: 'text', label: 'Other / Middle Names', on: { x: 34, y: 298, w: 254, h: 30 } },
          { kind: 'cells', label: 'Date of Birth (DD / MM / YYYY)', on: cellRow(304, 298, 257, 30, 8) },
          { kind: 'cells', label: 'Bank Verification Number (BVN)', on: cellRow(34, 356, 332, 30, 11) },
          ...TICKS.idType.map((t) => ({ kind: 'tick' as const, label: `Means of Identification: ${t.option}`, option: t.option, on: t.box })),
          { kind: 'text', label: 'Identification Document Number', on: { x: 34, y: 452, w: 254, h: 28 } },
        ],
      },
      {
        n: 3,
        title: 'Contact & Residential Address',
        top: 498,
        items: [
          { kind: 'cells', label: 'Mobile Phone Number', on: cellRow(34, 540, 296, 30, 11) },
          { kind: 'text', label: 'Email Address', on: { x: 346, y: 540, w: 215, h: 30 } },
          { kind: 'textarea', label: 'Residential Street Address (No P.O. Box)', on: { x: 34, y: 598, w: 527, h: 64 } },
          { kind: 'text', label: 'City / Local Government Area', on: { x: 34, y: 688, w: 254, h: 30 } },
          { kind: 'text', label: 'State of Residence', on: { x: 304, y: 688, w: 257, h: 30 } },
        ],
      },
    ],
  },
  {
    n: 2,
    sections: [
      {
        n: 4,
        title: 'Employment, Income & Opening Deposit',
        top: 54,
        items: [
          { kind: 'text', label: 'Occupation / Employer Name', on: { x: 34, y: 102, w: 306, h: 30 } },
          { kind: 'cells', label: 'Opening Deposit Amount', on: { ...cellRow(358, 102, 203, 30, 8), amount: true } },
          ...TICKS.incomeBand.map((t) => ({ kind: 'tick' as const, label: `Income band: ${t.option}`, option: t.option, on: t.box })),
        ],
      },
      {
        n: 5,
        title: 'Account Services & Electronic Channels (Tick All Required)',
        top: 214,
        items: TICKS.services.map((t) => ({ kind: 'tick' as const, label: `Service: ${t.option}`, option: t.option, on: t.box })),
      },
      {
        n: 6,
        title: 'Data Protection Notice, Declaration & Signature',
        top: 332,
        items: [
          { kind: 'signature', label: 'Customer Signature', on: { x: 34, y: 472, w: 274, h: 64 } },
          { kind: 'cells', label: 'Date Signed (DD / MM / YYYY)', on: cellRow(336, 494, 225, 30, 8) },
        ],
      },
    ],
  },
]

// ── Drawing the pages ──

const u = (n: number) => n * SCALE

/** The small print: a boxed notice, its words wrapped to the box. */
function notice(x: number, y: number, w: number, lines: string[], title?: string): string {
  const pad = 10
  const height = 12 + (title ? 14 : 0) + lines.length * 11.5
  const out = [`<rect x="${u(x)}" y="${u(y)}" width="${u(w)}" height="${u(height)}" fill="#FFFFFF" stroke="${RULE}" stroke-width="${SCALE}"/>`]
  let ty = y + pad + 6
  if (title) {
    out.push(`<text x="${u(x + pad)}" y="${u(ty)}" font-family="${NARROW}" font-size="${u(9)}" font-weight="700" fill="${INK}" letter-spacing="${u(0.4)}">${esc(title)}</text>`)
    ty += 13
  }
  for (const line of lines) {
    out.push(`<text x="${u(x + pad)}" y="${u(ty)}" font-family="${NARROW}" font-size="${u(8.6)}" fill="#374151">${esc(line)}</text>`)
    ty += 11.5
  }
  return out.join('')
}

/** A section bar: the number, then the section's name, on a dark band. */
function sectionBar(s: Section): string {
  return [
    `<rect x="${u(28)}" y="${u(s.top)}" width="${u(PAGE_W - 56)}" height="${u(22)}" fill="${INK}"/>`,
    `<rect x="${u(28)}" y="${u(s.top)}" width="${u(26)}" height="${u(22)}" fill="#334155"/>`,
    `<text x="${u(41)}" y="${u(s.top + 15)}" font-family="${NARROW}" font-size="${u(11)}" font-weight="700" fill="#FFFFFF" text-anchor="middle">${String(s.n).padStart(2, '0')}</text>`,
    `<text x="${u(60)}" y="${u(s.top + 15)}" font-family="${NARROW}" font-size="${u(10.5)}" font-weight="600" fill="#FFFFFF" letter-spacing="${u(0.9)}">${esc(s.title.toUpperCase())}</text>`,
  ].join('')
}

/** The faint paper grain: a tiled speckle, so the sheet reads as paper and not as a white panel. */
function grain(): string {
  return `<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="${W}" height="${H}" filter="url(#grain)" opacity="0.06"/>`
}

/** The bank's masthead on page 1: its mark, its name, and the form's own number. */
function masthead(): string {
  return [
    `<rect x="${u(28)}" y="${u(24)}" width="${u(24)}" height="${u(24)}" rx="${u(2)}" fill="${INK}"/>`,
    `<text x="${u(40)}" y="${u(41)}" font-family="${SANS}" font-size="${u(12)}" font-weight="700" fill="#FFFFFF" text-anchor="middle">M</text>`,
    `<text x="${u(60)}" y="${u(35)}" font-family="${SANS}" font-size="${u(13)}" font-weight="700" fill="${INK}" letter-spacing="${u(0.6)}">MERIDIAN TRUST BANK PLC</text>`,
    `<text x="${u(60)}" y="${u(45)}" font-family="${NARROW}" font-size="${u(8.5)}" fill="${MUTED}" letter-spacing="${u(0.3)}">RC 482910 · Licensed &amp; Regulated by the Central Bank of Nigeria</text>`,
    `<rect x="${u(455)}" y="${u(24)}" width="${u(112)}" height="${u(16)}" fill="${INK}"/>`,
    `<text x="${u(511)}" y="${u(35)}" font-family="${NARROW}" font-size="${u(9)}" font-weight="700" fill="#FFFFFF" text-anchor="middle" letter-spacing="${u(0.7)}">FORM MTB-AO-01</text>`,
    `<rect x="${u(28)}" y="${u(54)}" width="${u(PAGE_W - 56)}" height="${SCALE * 1.5}" fill="${INK}"/>`,
    `<text x="${u(567)}" y="${u(70)}" font-family="${SANS}" font-size="${u(11)}" font-weight="700" fill="${INK}" text-anchor="end" letter-spacing="${u(0.4)}">PERSONAL ACCOUNT OPENING FORM</text>`,
    `<text x="${u(567)}" y="${u(80)}" font-family="${NARROW}" font-size="${u(8)}" fill="${MUTED}" text-anchor="end">Complete in blue/black ink or with Assisa guided entry</text>`,
  ].join('')
}

/** The continuation heading on page 2. */
function continuation(): string {
  return [
    `<text x="${u(28)}" y="${u(36)}" font-family="${SANS}" font-size="${u(9)}" font-weight="700" fill="${INK}" letter-spacing="${u(0.4)}">MERIDIAN TRUST BANK PLC — ACCOUNT OPENING FORM (CONT’D)</text>`,
    `<text x="${u(567)}" y="${u(36)}" font-family="${NARROW}" font-size="${u(8.5)}" font-weight="600" fill="${MUTED}" text-anchor="end" letter-spacing="${u(0.4)}">FORM MTB-AO-01 · PAGE 2</text>`,
    `<rect x="${u(28)}" y="${u(42)}" width="${u(PAGE_W - 56)}" height="${SCALE}" fill="${INK}"/>`,
  ].join('')
}

/** The footer: the bank's name and the page number, under a rule. */
function footer(n: number, note: string): string {
  const y = PAGE_H - 22
  return [
    `<rect x="${u(28)}" y="${u(y - 6)}" width="${u(PAGE_W - 56)}" height="${SCALE * 0.7}" fill="${FAINT}"/>`,
    `<text x="${u(28)}" y="${u(y)}" font-family="${NARROW}" font-size="${u(8.5)}" fill="${MUTED}">MERIDIAN TRUST BANK PLC · ${esc(note)}</text>`,
    `<text x="${u(567)}" y="${u(y)}" font-family="${NARROW}" font-size="${u(8.5)}" fill="${MUTED}" text-anchor="end">PAGE ${n} OF 2 · FORM MTB-AO-01</text>`,
  ].join('')
}

/** The boxes themselves: a plain box, a comb of letter cells, a ruled space, a signature space. */
function drawBox(kind: Kind, on: Box0): string {
  const { x, y, w, h } = on
  const stroke = `fill="#FFFFFF" stroke="${RULE}" stroke-width="${SCALE}"`
  if (kind === 'cells') {
    const count = on.cells ?? 8
    const cw = w / count
    const out = [`<rect x="${u(x)}" y="${u(y)}" width="${u(w)}" height="${u(h)}" ${stroke}/>`]
    for (let i = 1; i < count; i++) out.push(`<rect x="${u(x + i * cw)}" y="${u(y)}" width="${SCALE * 0.6}" height="${u(h)}" fill="${RULE}"/>`)
    // A date's cells are grouped DD / MM / YYYY.
    if (count === 8) for (const i of [2, 4]) out.push(`<text x="${u(x + i * cw)}" y="${u(y + h * 0.72)}" font-family="${NARROW}" font-size="${u(11)}" font-weight="600" fill="${RULE}" text-anchor="middle">/</text>`)
    // The naira sign stands outside the amount's boxes.
    // (The gap before the boxes is narrow — the occupation box ends just left of them — so the sign
    // sits tucked against the first box, not touching the box beside it.)
    if (on.amount) out.push(`<text x="${u(x - 5)}" y="${u(y + h * 0.62)}" font-family="${NARROW}" font-size="${u(9)}" font-weight="700" fill="${INK}" text-anchor="end">₦</text>`)
    return out.join('')
  }
  if (kind === 'textarea') {
    return [
      `<rect x="${u(x)}" y="${u(y)}" width="${u(w)}" height="${u(h)}" ${stroke}/>`,
      `<rect x="${u(x + 8)}" y="${u(y + h / 2)}" width="${u(w - 16)}" height="${SCALE * 0.7}" fill="${FAINT}" opacity="0.75"/>`,
    ].join('')
  }
  if (kind === 'signature') {
    return [
      `<rect x="${u(x)}" y="${u(y)}" width="${u(w)}" height="${u(h)}" ${stroke}/>`,
      `<rect x="${u(x + 12)}" y="${u(y + h - 13)}" width="${u(w - 24)}" height="${SCALE * 0.8}" fill="${RULE}" opacity="0.7"/>`,
      `<text x="${u(x + 12)}" y="${u(y + h - 3)}" font-family="${NARROW}" font-size="${u(7.5)}" fill="${RULE}" letter-spacing="${u(0.4)}">SIGN ABOVE LINE</text>`,
    ].join('')
  }
  return `<rect x="${u(x)}" y="${u(y)}" width="${u(w)}" height="${u(h)}" ${stroke}/>`
}

/** Everything printed under a section bar, for one page. */
function drawSection(s: Section): string {
  const out: string[] = [sectionBar(s)]
  for (const item of s.items) {
    if (item.kind === 'tick') {
      const { x, y, w, h } = item.on
      out.push(`<rect x="${u(x)}" y="${u(y)}" width="${u(w)}" height="${u(h)}" ${`fill="#FFFFFF" stroke="${RULE}" stroke-width="${SCALE}"`}/>`)
      out.push(`<text x="${u(x + w + 8)}" y="${u(y + h - 3)}" font-family="${NARROW}" font-size="${u(10.5)}" font-weight="500" fill="${INK}">${esc(item.option)}</text>`)
      continue
    }
    out.push(drawBox(item.kind, item.on))
  }
  return out.join('')
}

/** The hatched "for bank use only" block on page 2: never asked, never filled in. */
function bankUse(): string {
  const x = 28
  const y = 562
  const w = PAGE_W - 56
  const h = 236
  const cells = Array.from({ length: 10 }, (_, i) => `<rect x="${u(x + 14 + (i * (w - 28)) / 10)}" y="${u(y + 56)}" width="${u((w - 28) / 10)}" height="${u(26)}" fill="#FFFFFF" stroke="${RULE}" stroke-width="${SCALE * 0.8}"/>`).join('')
  const field = (fx: number, fy: number, fw: number, name: string, fh = 26) =>
    `<text x="${u(fx)}" y="${u(fy)}" font-family="${NARROW}" font-size="${u(8.5)}" font-weight="600" fill="${MUTED}" letter-spacing="${u(0.3)}">${esc(name.toUpperCase())}</text>` +
    `<rect x="${u(fx)}" y="${u(fy + 5)}" width="${u(fw)}" height="${u(fh)}" fill="#FFFFFF" stroke="${RULE}" stroke-width="${SCALE * 0.8}"/>`
  return [
    `<defs><pattern id="hatch" width="${u(10)}" height="${u(10)}" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse"><line x1="0" y1="0" x2="0" y2="${u(10)}" stroke="${MUTED}" stroke-width="${SCALE * 1.2}"/></pattern></defs>`,
    `<rect x="${u(x)}" y="${u(y)}" width="${u(w)}" height="${u(h)}" fill="#F6F5F0" stroke="${INK}" stroke-width="${SCALE * 1.5}"/>`,
    `<rect x="${u(x)}" y="${u(y)}" width="${u(w)}" height="${u(h)}" fill="url(#hatch)" opacity="0.22"/>`,
    `<rect x="${u(x)}" y="${u(y)}" width="${u(w)}" height="${u(22)}" fill="${INK}"/>`,
    `<text x="${u(x + 12)}" y="${u(y + 15)}" font-family="${NARROW}" font-size="${u(10)}" font-weight="700" fill="#FFFFFF" letter-spacing="${u(1)}">FOR BANK USE ONLY — DO NOT WRITE IN THIS SECTION</text>`,
    `<text x="${u(x + w - 12)}" y="${u(y + 15)}" font-family="${NARROW}" font-size="${u(8.5)}" fill="#CBD5E1" text-anchor="end" letter-spacing="${u(0.5)}">OFFICIAL USE</text>`,
    `<text x="${u(x + 14)}" y="${u(y + 48)}" font-family="${NARROW}" font-size="${u(8.5)}" font-weight="600" fill="${MUTED}" letter-spacing="${u(0.3)}">ACCOUNT NUMBER ALLOCATED (NUBAN)</text>`,
    cells,
    field(x + 14, y + 96, 150, 'Branch code & Sol ID'),
    field(x + 200, y + 96, 150, 'Authoriser ID'),
    field(x + 14, y + 150, 300, 'Account officer name & signature', 46),
    `<text x="${u(x + 14)}" y="${u(y + 216)}" font-family="${NARROW}" font-size="${u(8.5)}" fill="${MUTED}">☐ BVN Verified    ☐ ID Sighted    ☐ Sanctions Screened</text>`,
    `<text x="${u(x + w - 14)}" y="${u(y + 216)}" font-family="${NARROW}" font-size="${u(8.5)}" fill="${MUTED}" text-anchor="end">Compliance verification stamp &amp; date</text>`,
  ].join('')
}

/** One page of the form, drawn. */
function drawPage(n: number): string {
  const body: string[] = []
  if (n === 1) {
    body.push(masthead())
    for (const s of LAYOUT[0].sections) body.push(drawSection(s))
    body.push(
      notice(
        34,
        738,
        PAGE_W - 68,
        [
          'Please ensure your name and date of birth match your Bank Verification Number (BVN) and',
          'government-issued identification card. Utility bill verification may be requested for',
          'Tier 3 accounts.',
        ],
        'KYC NOTICE',
      ),
    )
    body.push(footer(1, 'PERSONAL ACCOUNT OPENING FORM'))
  } else {
    body.push(continuation())
    for (const s of LAYOUT[1].sections) body.push(drawSection(s))
    body.push(
      notice(34, 364, PAGE_W - 68, [
        'Meridian Trust Bank PLC processes your personal information strictly to open and operate your',
        'account, verify your identity against CBN / NIBSS registries, and meet statutory',
        'anti-money-laundering obligations. Assisa Bank Privacy Mode ensures your conversation is never',
        'stored and your BVN is never read aloud. By signing below, I confirm that all details',
        'entered on this form are true, accurate, and complete.',
      ], 'DATA PROTECTION & CUSTOMER DECLARATION (NDPA 2023)'),
    )
    body.push(bankUse())
    body.push(footer(2, 'RETAIN CUSTOMER RECEIPT AFTER VERIFICATION'))
  }
  // Every printed label, where the deployment prints it.
  for (const l of LABELS.filter((label) => label.page === n)) {
    body.push(`<text x="${u(l.x)}" y="${u(l.y + 11)}" font-family="${NARROW}" font-size="${u(9.5)}" font-weight="600" fill="${INK}" letter-spacing="${u(0.3)}">${esc(l.text.toUpperCase())}${l.sub ? `<tspan font-weight="400" font-size="${u(8.5)}" fill="${MUTED}" dx="${u(4)}">${esc(l.sub)}</tspan>` : ''}</text>`)
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${PAPER}"/>${grain()}<rect x="${u(16)}" y="${u(16)}" width="${u(PAGE_W - 32)}" height="${u(PAGE_H - 32)}" fill="none" stroke="${RULE}" stroke-width="${SCALE * 0.6}" opacity="0.4"/>${body.join('')}</svg>`
}

/** The two pages, as SVG images, with their size. */
export const MERIDIAN_PAGES = LAYOUT.map(({ n }) => ({ svg: drawPage(n), w: W, h: H }))

// ── The form, as Assisa reads it ──

/** A box on a page, in the deployment's units, as the reading describes it (fractions of the page),
 *  with the printed label and where its answer is written. */
function readField(
  label: string,
  kind: RawField['kind'],
  on: Box0 & { page: number },
  more: Partial<RawField> = {},
): RawField {
  return {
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
    page: on.page,
    box: frac(on.x, on.y, on.w, on.h),
    option_boxes: [],
    ...more,
  }
}

/** A tick group: the question's own box is the squares' row, and each option's square its own. */
function readTicks(label: string, page: 1 | 2, ticks: { option: string; box: Box0 }[], more: Partial<RawField> = {}): RawField {
  const first = ticks[0].box
  const last = ticks[ticks.length - 1].box
  return readField(label, 'choice', { ...first, page, x: first.x, y: first.y, w: last.x + last.w - first.x, h: first.h }, {
    options: ticks.map((t) => t.option),
    option_boxes: ticks.map((t) => ({ option: t.option, ...frac(t.box.x, t.box.y, t.box.w, t.box.h) })),
    ...more,
  })
}

/**
 * A group more than one of may be ticked. The reading says so with its own kind (`multi_choice`),
 * which keeps the form's answer to the customer's very words: every service they named is written
 * on the form, and each of them gets a tick.
 */
function readMulti(label: string, page: 1 | 2, ticks: { option: string; box: Box0 }[], more: Partial<RawField> = {}): RawField {
  return readTicks(label, page, ticks, { ...more, kind: 'multi_choice' })
}

/** One box a letter to a cell (the deployment draws these as a comb of cells: one row). */
function cellsOf(on: Box0): NonNullable<RawField['cells']> {
  const count = on.cells ?? 8
  const w = on.w / count
  return Array.from({ length: count }, (_, i) => frac(on.x + i * w, on.y, w, on.h))
}

/** The box with this printed label, and the page it is on. */
const byLabel = (label: string): { box: Box0; page: 1 | 2 } => {
  for (const page of LAYOUT) {
    for (const s of page.sections) {
      for (const item of s.items) {
        if (item.kind === 'tick') continue
        if (item.label === label) return { box: item.on, page: page.n as 1 | 2 }
      }
    }
  }
  throw new Error(`The Meridian form has no box called ${label}`)
}

const cellsField = (label: string, kind: RawField['kind'], more: Partial<RawField> = {}): RawField => {
  const { box, page } = byLabel(label)
  return readField(label, kind, { ...box, page }, { cells: cellsOf(box), ...more })
}

const textField = (label: string, kind: RawField['kind'], more: Partial<RawField> = {}): RawField => {
  const { box, page } = byLabel(label)
  return readField(label, kind, { ...box, page }, more)
}

export const MERIDIAN_READING: RawForm = {
  form_name: 'Personal account opening',
  institution: 'Meridian Trust Bank PLC',
  summary: 'Opening a savings, current, domiciliary or student account: the form FORM MTB-AO-01.',
  readable: true,
  problems: [],
  identity_needed: true,
  identity_reason: 'Opening an account is done in the customer’s own name, so the bank checks their identity first.',
  sections: [
    {
      title: 'Account type',
      fields: [
        readTicks('Account type', 1, TICKS.accountType, {
          question: 'Which account would you like to open?',
          simpler: 'Savings, Current, Domiciliary or Student account?',
        }),
      ],
    },
    {
      title: 'Personal details',
      fields: [
        readTicks('Title', 1, TICKS.title, { required: false, question: 'How should the bank address you: Mr, Mrs, Ms, Dr or Chief?', simpler: 'Mr, Mrs, Ms, Dr or Chief? You can skip this.' }),
        textField('Surname / Family Name', 'name', { question: 'What is your surname?' }),
        textField('First Name', 'name', { question: 'And your first name?' }),
        textField('Other / Middle Names', 'name', { required: false, question: 'Do you have other names or a middle name? It’s fine if you don’t.', ask_for: 'Okay. What are your other names?' }),
        cellsField('Date of Birth (DD / MM / YYYY)', 'date', { question: 'What is your date of birth?', simpler: 'When were you born? For example, 14 March 1991.' }),
        cellsField('Bank Verification Number (BVN)', 'number', { sensitive: 'national_id', required: false }),
        // The paper has a square for which ID, and its own box for the number: two questions, where
        // the deployment asked both in one breath (reported in docs/MERIDIAN_A4_FORM.md).
        readTicks('Means of identification', 1, TICKS.idType, {
          question: 'Which means of identification do you have with you?',
          simpler: 'Is it your NIN, passport, driver’s licence or voter’s card?',
        }),
        // A national ID number is never taken by Assisa (features/forms/normalise.ts: a secret), so
        // this box is left for the counter, like the BVN — the square above still records which ID.
        textField('Identification Document Number', 'reference', { sensitive: 'national_id', required: false }),
      ],
    },
    {
      title: 'Contact & address',
      fields: [
        cellsField('Mobile Phone Number', 'phone', { question: 'What is your mobile phone number?' }),
        textField('Email Address', 'email', { required: false, question: 'Do you have an email address? It’s fine if you don’t.', simpler: 'Do you have an email? If yes, please tell me. If not, just say no.', ask_for: 'Great. What’s your email address?' }),
        // Three boxes on the paper, asked as one address: the street and town are written in the
        // broad box and the town in its own, and the state is its own question (the deployment asked
        // for all three in one answer, and read the state in with the street: reported in
        // docs/MERIDIAN_A4_FORM.md).
        textField('Residential Street Address (No P.O. Box)', 'address', {
          question: 'What is your home address? The house number and the street.',
          simpler: 'Where do you live? The house number, the street, and the town.',
        }),
        textField('City / Local Government Area', 'text', {
          question: 'And which town or local government area is that in?',
          simpler: 'Which town is that? For example, Surulere or Ikeja.',
        }),
        textField('State of Residence', 'text', { question: 'Which state is that in?', simpler: 'Which state do you live in? For example, Lagos.' }),
      ],
    },
    {
      title: 'Employment & income',
      fields: [
        textField('Occupation / Employer Name', 'text', { question: 'What do you do for work, and who do you work for?', simpler: 'Which work do you do? For example, pharmacist at MedCore.' }),
        cellsField('Opening Deposit Amount', 'money', { question: 'How much are you opening the account with, in naira?', simpler: 'How much will you put in the account today? In naira.' }),
        // The band, naming every band as it is printed: a band said as people say it ("500k to 1.5M")
        // is matched to the printed option (features/assistant/answers.ts).
        readTicks('Income band', 2, TICKS.incomeBand, {
          question: 'What is your monthly income band?',
          simpler: 'Which band is your income: under ₦150,000, ₦150k – ₦500k, ₦500k – ₦1.5M, or above ₦1.5M?',
        }),
      ],
    },
    {
      title: 'Account services',
      fields: [
        readMulti('Services', 2, TICKS.services, {
          question: 'Which services would you like on the account? You can pick more than one.',
          simpler: 'Which do you want: a debit card, the mobile app, SMS alerts, a cheque book or USSD?',
        }),
      ],
    },
    {
      title: 'Declaration & signature',
      fields: [
        readField('Customer Signature', 'signature', { page: 2, x: 34, y: 472, w: 274, h: 64 }, { required: false }),
        // Dated by Assisa on the day it is filled in (with the customer's confirmation), so the
        // customer is never asked what day it is. The printed label says which date it is.
        readField('Date Signed', 'date', { page: 2, x: 336, y: 494, w: 225, h: 30 }, {
          cells: cellsOf({ x: 336, y: 494, w: 225, h: 30, cells: 8 }),
          required: false,
          inferred: true,
          question: 'Assisa writes today’s date here.',
          simpler: 'Assisa writes today’s date here.',
        }),
      ],
    },
  ],
}

/*
 * The pages' own layout, as a browser's reading of the drawn page gives it: where each printed word
 * is, and every place made to be written in (a box, a comb of letter cells, a tick square).
 */
function layoutOf(n: 1 | 2): Layout {
  const sections = LAYOUT.find((p) => p.n === n)!.sections
  const spots: Spot[] = []
  const sectionBoxes: Box[] = []
  for (const s of sections) for (const item of s.items) {
    const box = frac(item.on.x, item.on.y, item.on.w, item.on.h)
    if (item.kind === 'cells') {
      // One comb: the row of cells, each its own spot's cells.
      spots.push({ kind: 'comb', box, cells: cellsOf(item.on) })
      sectionBoxes.push(box)
    } else {
      spots.push({ kind: item.kind === 'tick' ? 'tick' : 'box', box })
      if (item.kind !== 'tick') sectionBoxes.push(box)
    }
  }
  void sectionBoxes
  return { spots, words: printedWords(n) }
}

const read = normalise(MERIDIAN_READING, 'meridian-personal-ao-01', MERIDIAN_PAGES.map(({ w, h }, i) => ({ w, h, layout: layoutOf((i + 1) as 1 | 2) })))
if (!read.ok) throw new Error(`The Meridian form could not be set up: ${read.problems.join(' ')}`)

/** The form Assisa fills in: the Meridian A4 form, set up by the same rules as any uploaded form. */
export const MERIDIAN_FORM: Workflow = read.form
/** What those rules left out of the questions, and why (shown to staff before publishing). */
export const MERIDIAN_LEFT_OUT = read.left

/** The form's questions in Nigerian Pidgin, as the Pidgin step writes them (server/formPidgin.ts):
 *  the demo uses these instead of calling the service. The form's own printed words are unchanged. */
export const MERIDIAN_PIDGIN: Record<string, { question: string; simpler: string; ask_for: string | null }> = {
  accountType: { question: 'Wish kind of account you wan open?', simpler: 'Savings, Current, Domiciliary or Student account?', ask_for: null },
  title: { question: 'How you wan make the bank call you: Mr, Mrs, Ms, Dr or Chief?', simpler: 'Mr, Mrs, Ms, Dr or Chief? You fit skip am.', ask_for: null },
  customerName: { question: 'Please, wetin be your full name?', simpler: 'Wetin be your name?', ask_for: null },
  otherMiddleNames: { question: 'You get other name or middle name? No wahala if you no get.', simpler: 'You get other name? If yes, talk am. If no, just talk say no.', ask_for: 'Okay. Wetin be the other names?' },
  dateOfBirthDdMmYyyy: { question: 'Wetin be your date of birth?', simpler: 'When dem born you? For example, 14 March 1991.', ask_for: null },
  phone: { question: 'Wetin be your phone number?', simpler: 'Which phone number the bank fit call you?', ask_for: null },
  email: { question: 'You get email address? No wahala if you no get.', simpler: 'You get email? If yes, please tell me. If no, just talk say no.', ask_for: 'Okay. Wetin be your email address?' },
  address: { question: 'Wetin be your house address? The street, the town and the state.', simpler: 'Where you dey live? The house number, the street and the town.', ask_for: null },
  cityLocalGovernmentArea: { question: 'Which town or local government area that one dey?', simpler: 'Which town? For example, Surulere or Ikeja.', ask_for: null },
  stateOfResidence: { question: 'Which state you dey live?', simpler: 'Which state? For example, Lagos.', ask_for: null },
  occupationEmployerName: { question: 'Wetin you dey do for work, and who you dey work for?', simpler: 'Which work you dey do? For example, pharmacist for MedCore.', ask_for: null },
  openingDepositAmount: { question: 'How much you wan put inside the account today, for naira?', simpler: 'How much you wan open the account with? For naira.', ask_for: null },
  incomeBand: { question: 'About how much you dey earn in one month?', simpler: 'Which one be your monthly money: under ₦150,000, ₦150k to ₦500k, ₦500k to ₦1.5M, or above ₦1.5M?', ask_for: null },
  services: { question: 'Which service you want for the account? You fit pick more than one.', simpler: 'Which one you want: debit card, mobile app, SMS alerts, cheque book or USSD?', ask_for: null },
  dateSigned: { question: 'Assisa go write today date here.', simpler: 'Assisa go write today date here.', ask_for: null },
}
