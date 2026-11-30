// The paper: where everything sits on a bank's form.
//
// Ported from the agon-agent reference design (docs/PAPER_ON_SCREEN.md). The reference draws its A4
// form by hand, one absolute position per printed line, and reads its field positions out of the same
// numbers. We cannot: our forms are not written by us, they are read by a service from a bank's own
// upload. So the layout is *computed* once, here, and then used twice — by the drawing
// (ui/organisms/PaperPage.tsx) to put the printing on the sheet, and by the camera
// (features/kiosk/camera.ts) to know where to look. One source, so a box can never be drawn in one
// place and looked at in another. That was the shape of the bug that made the earlier attempt
// unreadable on a phone: a form drawn at one size, a camera aimed at boxes measured at another.
//
// The page is 595×842 units — real A4 at 72dpi, the reference's own page size. Every number below is
// in page units, never pixels and never percent, so the whole drawing scales by one factor and stays
// sharp at any zoom.

import type { FieldDef, Workflow } from '../../types'

/** A4, in page units: 72 to the inch, so 595 × 842 is 210 × 297mm exactly. */
export const PAGE_WIDTH = 595
export const PAGE_HEIGHT = 842
/** The ratio the camera uses when it fits a page to a window. */
export const PAGE_RATIO = PAGE_HEIGHT / PAGE_WIDTH

/** A rectangle on the page, in page units from its top left. */
export type Rect = { x: number; y: number; w: number; h: number }

/** The printing's own palette: these are inks and papers, not UI colours, which is why they are
 *  fixed here rather than read from the theme. The form is a printed object on a lit desk. */
export const PRINT = {
  /** The dark a bank prints its rules and headings in. */
  press: '#1F2937',
  /** Small print: the line under a heading, the reference's label. */
  faint: '#5B6472',
  /** A box's ruled line. */
  line: '#8B95A3',
  /** A box's inside, a touch lighter than the sheet. */
  box: 'rgba(255, 255, 255, 0.62)',
  /** Written by hand: ballpoint, not biro-black, so it reads as someone's own writing. */
  ink: '#1F3FB0',
  /** The accent the reference marks the live section and the active box with. */
  clay: '#D97757',
} as const

/** Where an answer is written, and how. */
export type Placed = {
  key: string
  rect: Rect
  /** How the answer is written. */
  as: 'text' | 'cells' | 'tick' | 'tall'
  /** Cells: how many, and whether they are a date (with its printed slashes). */
  cells?: number
  date?: boolean
  /** A tick: which printed option this square is for. Several squares share one field's key. */
  option?: string
}

/** Something printed on the sheet: a label, a notice, a rule, the masthead. */
export type Printed = {
  kind: 'resting' | 'masthead' | 'continued' | 'rule' | 'notice' | 'tickLabel' | 'slash' | 'footer'
  text?: string
  rect: Rect
}

/** A numbered section of the form. */
export type Section = { number: number; title: string; rect: Rect; active: boolean }

/** One page of the form, ready to draw and to aim a camera at. */
export type PaperPage = {
  index: number
  sections: Section[]
  printed: Printed[]
  /** Every place an answer can land on this page. */
  places: Placed[]
}

/** The whole form as paper. */
export type Paper = {
  pages: PaperPage[]
  /** Where each field's answer goes, by key. Absent for a field with no box on the drawn form. */
  at: Record<string, Placed>
  /** Every place on the form, in the order the questions are asked: the camera's guide. */
  order: string[]
}

// ── Measurements, in page units ──

/** The margin inside the page's fine print rule, and where printing starts inside that. */
const EDGE = 28
const INSET = 34
const GUTTER = 14
/** A box's height, by what is written in it. */
const BOX = { line: 46, tall: 96, cell: 30, tick: 16 } as const
/** Space between a label and its box, between rows, and above a section's first label. */
const LABEL_TO_BOX = 15
const ROW_GAP = 16
const BAR = 30
const BAR_TO_FIRST = 10

/** Two columns for the half-width boxes. */
const COL = (PAGE_WIDTH - 2 * INSET - GUTTER) / 2

/** Where the body begins on page one (under the masthead) and where it must stop on every page. */
const MASTHEAD_TOP = 24
const BODY_TOP = 132
const FOOTER_TOP = PAGE_HEIGHT - 44
const NOTICE_TOP = PAGE_HEIGHT - 116

/** Whether an answer runs long enough to need the sheet's whole width. */
const wideFor = (def: FieldDef) =>
  def.kind === 'address' ||
  def.kind === 'longtext' ||
  def.kind === 'email' ||
  def.kind === 'text' ||
  // A label longer than its half of the sheet would print over the other column's.
  def.label.length > 30

/** How a field's answer is written. */
const asFor = (def: FieldDef): Placed['as'] => {
  if (def.kind === 'choice') return 'tick'
  if (def.kind === 'longtext' || def.kind === 'address') return 'tall'
  if (def.kind === 'date' || def.kind === 'account') return 'cells'
  return 'text'
}

/** The form's sections, in the order it prints them: its own when it has them, otherwise one. */
function sectionsOf(form: Workflow): { title: string; keys: string[] }[] {
  return form.sections?.length ? form.sections : [{ title: 'Details', keys: form.fields.map((f) => f.key) }]
}

/** One thing to print or fill, laid out within its row. */
type Cell = { def: FieldDef; rect: Rect; as: Placed['as']; option?: string }

/** A row of the page: one full-width item, or two half-width ones side by side. */
type Row = { height: number; cells: Cell[] }

/** A section ready to be placed: its title, and its rows already measured. */
type Block = { title: string; rows: Row[]; height: number }

/** Measures one field into a row, at a given x and width. */
function cellFor(def: FieldDef, x: number, w: number, y: number): Cell & { height: number } {
  const as = asFor(def)
  if (as === 'tick') return { def, as, rect: { x, y: y + LABEL_TO_BOX, w: BOX.tick, h: BOX.tick }, height: LABEL_TO_BOX + BOX.tick }
  const h = as === 'tall' ? BOX.tall : as === 'cells' ? BOX.cell : BOX.line
  return { def, as, rect: { x, y: y + LABEL_TO_BOX, w, h }, height: LABEL_TO_BOX + h }
}

/** Lays one section out into rows, measured from its own top. */
function blockFor(title: string, keys: string[], form: Workflow): Block {
  const rows: Row[] = []
  let pendingHalf: Cell | null = null

  const flushHalf = () => {
    if (!pendingHalf) return
    rows.push({ height: LABEL_TO_BOX + BOX.line, cells: [pendingHalf] })
    pendingHalf = null
  }

  for (const key of keys) {
    const def = form.fields.find((f) => f.key === key)
    if (!def) continue
    const as = asFor(def)

    if (as === 'tick') {
      flushHalf()
      // A row of tick squares, each with its printed option beside it. The option's word length is
      // estimated rather than measured: there is no font metric at layout time, and a square only has
      // to sit beside its own word. The reference estimates its widths the same way.
      const cells: Cell[] = []
      let x = INSET
      for (const option of def.options ?? []) {
        const labelW = Math.max(24, option.length * 4.6 + 6)
        if (x + BOX.tick + 4 + labelW > PAGE_WIDTH - INSET && cells.length) break
        const c = cellFor(def, x, BOX.tick, 0)
        cells.push({ ...c, option })
        x += BOX.tick + 4 + labelW + GUTTER
      }
      if (cells.length) rows.push({ height: LABEL_TO_BOX + BOX.tick, cells })
      continue
    }

    if (as === 'tall' || as === 'cells' || wideFor(def)) {
      flushHalf()
      const c = cellFor(def, INSET, PAGE_WIDTH - 2 * INSET, 0)
      rows.push({ height: c.height, cells: [c] })
      continue
    }

    if (pendingHalf) {
      rows.push({ height: Math.max(LABEL_TO_BOX + BOX.line, LABEL_TO_BOX + BOX.line), cells: [pendingHalf, cellFor(def, INSET + COL + GUTTER, COL, 0)] })
      pendingHalf = null
    } else {
      pendingHalf = cellFor(def, INSET, COL, 0)
    }
  }
  flushHalf()

  const height = rows.reduce((sum, r) => sum + r.height + ROW_GAP, BAR + BAR_TO_FIRST)
  return { title, rows, height }
}

/** How much room each page leaves for the body, above the notice and the footer. */
const BODY_BOTTOM = NOTICE_TOP - 8
const CONTINUED_TOP = 64
const bodyRoom = (first: boolean) => BODY_BOTTOM - (first ? BODY_TOP : CONTINUED_TOP)

/**
 * Places blocks down pages. A section is never split across two sheets unless it cannot fit on one:
 * a section's heading alone at the foot of a page is a printing mistake.
 */
function acrossPages(blocks: Block[]): { first: boolean; placed: { block: Block; top: number }[] }[] {
  const pages: { first: boolean; placed: { block: Block; top: number }[] }[] = []
  let placed: { block: Block; top: number }[] = []
  let first = true
  let y = first ? BODY_TOP : CONTINUED_TOP

  const newPage = () => {
    if (placed.length) pages.push({ first, placed })
    placed = []
    first = false
    y = CONTINUED_TOP
  }

  for (const block of blocks) {
    if (placed.length && y + block.height > (first ? BODY_TOP : CONTINUED_TOP) + bodyRoom(first)) {
      newPage()
    }
    placed.push({ block, top: y })
    y += block.height
  }
  if (placed.length) pages.push({ first, placed })
  return pages.length ? pages : [{ first: true, placed: [] }]
}

/**
 * The whole form as paper.
 *
 * `active`: the key of the field being asked about now, so its section's number is marked in clay —
 * how the reference shows a customer where on the sheet they are.
 */
export function layOutPaper(form: Workflow, active?: string): Paper {
  const blocks = sectionsOf(form).map((s) => blockFor(s.title, s.keys, form))
  const pages = acrossPages(blocks)
  const activeField = form.fields.find((f) => f.key === active)
  const activeTitle = activeField
    ? sectionsOf(form).find((s) => s.keys.includes(activeField.key))?.title
    : undefined

  const at: Record<string, Placed> = {}
  const order: string[] = []

  const out: PaperPage[] = pages.map((page, pageIndex) => {
    const printed: Printed[] = []
    const places: Placed[] = []
    const bars: Section[] = []

    // The fine print rule inside every sheet's edge.
    printed.push({ kind: 'rule', rect: { x: 16, y: 16, w: PAGE_WIDTH - 32, h: PAGE_HEIGHT - 32 } })

    if (page.first) {
      printed.push({ kind: 'masthead', rect: { x: EDGE, y: MASTHEAD_TOP, w: PAGE_WIDTH - 2 * EDGE, h: 84 } })
    } else {
      printed.push({ kind: 'continued', text: form.name, rect: { x: EDGE, y: 22, w: PAGE_WIDTH - 2 * EDGE, h: 22 } })
    }

    // How much room this sheet has left over, spread between its rows. A form drawn to fill its page
    // reads as typeset; one that stops two-thirds of the way down reads as unfinished, and that is
    // exactly what the first attempt looked like.
    const contentBottom = page.placed.reduce((b, p) => Math.max(b, p.top + p.block.height), 0)
    const spare = Math.max(0, BODY_BOTTOM - contentBottom)
    const rows = page.placed.reduce((n, p) => n + p.block.rows.length, 0)
    // A section's bar and its first row stay where they are; the room goes into the gaps *between*
    // rows, so a sheet that ends early is typeset rather than padded. Capped at 26 units — past that
    // the spaces read as a gap in the form rather than as generous typesetting.
    const extra = rows > 0 ? Math.max(0, Math.min(spare / rows, 26)) : 0

    for (const { block, top } of page.placed) {
      const isActive = block.title === activeTitle
      // Numbered across the whole form, not per sheet: a section that lands on page two is section
      // five, and reprinting it as "01" is how a form stops looking like a form.
      const number = blocks.findIndex((b) => b === block) + 1
      bars.push({ number: number || bars.length + 1, title: block.title, rect: { x: EDGE, y: top, w: PAGE_WIDTH - 2 * EDGE, h: BAR }, active: isActive })

      let y = top + BAR + BAR_TO_FIRST
      for (const row of block.rows) {
        // A row of tick squares is one question, so it gets one resting label, over the whole row —
        // not the same words printed again above every option, which is what a per-box label did.
        const first = row.cells[0]
        if (first) {
          const span = row.cells.reduce((w, c) => Math.max(w, c.rect.x + c.rect.w - first.rect.x), 0)
          printed.push({
            kind: 'resting',
            text: `${first.def.label}${first.def.required ? '' : ' (optional)'}`,
            rect: { x: first.rect.x, y: y + LABEL_TO_BOX - 11, w: Math.max(span, 120), h: 11 },
          })
        }
        for (const cell of row.cells) {
          const rect = { ...cell.rect, y: y + LABEL_TO_BOX }

          if (cell.as === 'tick') {
            const option = cell.option ?? ''
            printed.push({
              kind: 'tickLabel',
              text: option,
              rect: { x: rect.x + rect.w + 4, y: rect.y, w: Math.max(24, option.length * 4.6 + 6), h: rect.h },
            })
            const placed: Placed = { key: cell.def.key, rect, as: 'tick', option }
            places.push(placed)
            at[cell.def.key] = placed
            if (!order.includes(cell.def.key)) order.push(cell.def.key)
            continue
          }

          const date = cell.def.kind === 'date'
          const placed: Placed = {
            key: cell.def.key,
            rect,
            as: date ? 'cells' : cell.as,
            ...(cell.as === 'cells' ? { cells: date ? 8 : 10 } : {}),
            ...(date ? { date: true } : {}),
          }
          places.push(placed)
          at[cell.def.key] = placed
          if (!order.includes(cell.def.key)) order.push(cell.def.key)

          // A date's cells carry their printed slashes.
          if (date) {
            const cw = rect.w / 8
            for (const i of [2, 4]) {
              printed.push({ kind: 'slash', text: '/', rect: { x: rect.x + cw * i - 5, y: rect.y, w: 10, h: rect.h } })
            }
          }
        }
        y += row.height + ROW_GAP + extra
      }
    }

    // The KYC reminder on the first sheet and the data-protection notice on every later one: both are
    // printed on real Nigerian account-opening forms, and both are about privacy, which is the point.
    printed.push({ kind: 'notice', text: pageIndex === 0 ? 'kyc' : 'ndpa', rect: { x: INSET, y: NOTICE_TOP, w: PAGE_WIDTH - 2 * INSET, h: 52 } })
    printed.push({ kind: 'footer', text: `${pageIndex + 1}`, rect: { x: EDGE, y: FOOTER_TOP, w: PAGE_WIDTH - 2 * EDGE, h: 20 } })

    return { index: pageIndex, sections: bars, printed, places }
  })

  return { pages: out, at, order }
}
