// The camera on the paper.
//
// Ported from the agon-agent reference (docs/PAPER_ON_SCREEN.md), whose arithmetic it shares almost
// number for number: pages placed in a world, a scale and a translate per question, the active box
// held at ~38% of the screen's height on a desk and ~32% on a phone.
//
// Why a camera at all: a whole A4 sheet fitted to a laptop's height is about 470px of paper on a
// 1440px screen, and a bank form at 470px is small print nobody can read. The reference does not fit
// the sheet; it draws it at a size you can read and moves it so the box being asked about is where
// your eye already is. That is the whole idea, and it is the reason this screen works.

import { PAGE_WIDTH, PAGE_HEIGHT, PAGE_RATIO, type Rect } from '../forms/paper'
import type { Paper, Placed } from '../forms/paper'

/** Below this width the layout is a phone's: pages stacked, one at a time. */
export const DESK_BREAKPOINT = 900
/** Space between pages in the world: a desk shows two across, a phone stacks them with a smaller gap. */
export const PAGE_GAP = 24
const PAGE_GAP_PHONE = 20

/** A window the camera looks through. */
export type View = { width: number; height: number }

export type PageLayout = {
  desktop: boolean
  /** Where each page's top-left corner sits in the world, in page units. */
  offsets: { x: number; y: number }[]
  worldWidth: number
  worldHeight: number
  /** The smallest the form may be drawn: one whole page in view (a phone: the page's width). */
  minScale: number
  /** The largest, whatever the arithmetic says: there is no point in a box filling the screen. */
  maxScale: number
}

/** Where the camera is: a scale about the world's origin, then a translation, in screen pixels. */
export type Camera = { scale: number; x: number; y: number }

/**
 * The widest the paper is ever drawn. At 1071px across a 595-unit page the form's 9.5-unit small
 * print comes out at ~17px, which is the reference's own sizing and comfortably legible. Beyond that
 * the sheet is simply huge and the customer has lost the page.
 */
export const READABLE_WIDTH = 1071
/** How much bigger than the window a phone may draw the sheet, so it bleeds off both edges. */
export const PHONE_OVERSCAN = 1.6
/** The share of the window's width the box being asked about should take. */
export const BOX_SHARE = 0.72

/** How many pages sit side by side on a desk. */
const ACROSS = 2
/** Clearance kept around the sheet on a desk, and the room the caption and the strip need. */
const DESK_MARGIN_X = 28
const DESK_TOP_CLEAR = 104
const DESK_FOOT_CLEAR = 150
const DESK_BOTTOM_CLEAR = DESK_FOOT_CLEAR
const PHONE_MARGIN_X = 16

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/**
 * Places the pages in a world and works out the two limits the scale is kept within.
 *
 * A desk shows two pages across, as the reference does, because a two-page form seen whole is a
 * better answer to "is this correct?" than two separate looks. A phone stacks them.
 */
export function layOutPaperPages(paper: Paper, view: View): PageLayout {
  const count = Math.max(1, paper.pages.length)
  const desktop = view.width >= DESK_BREAKPOINT
  const offsets: { x: number; y: number }[] = []

  if (desktop) {
    const rows = Math.ceil(count / ACROSS)
    for (let i = 0; i < count; i++) {
      offsets.push({ x: (i % ACROSS) * (PAGE_WIDTH + PAGE_GAP), y: Math.floor(i / ACROSS) * (PAGE_HEIGHT + PAGE_GAP) })
    }
    const worldWidth = Math.min(count, ACROSS) * PAGE_WIDTH + (Math.min(count, ACROSS) - 1) * PAGE_GAP
    const worldHeight = rows * PAGE_HEIGHT + (rows - 1) * PAGE_GAP
    const roomW = Math.max(320, view.width - 2 * DESK_MARGIN_X)
    const roomH = Math.max(300, view.height - DESK_TOP_CLEAR - DESK_BOTTOM_CLEAR)
    return { desktop, offsets, worldWidth, worldHeight, minScale: Math.min(roomW / worldWidth, roomH / worldHeight), maxScale: 1.8 }
  }

  for (let i = 0; i < count; i++) offsets.push({ x: 0, y: i * (PAGE_HEIGHT + PAGE_GAP_PHONE) })
  const worldWidth = PAGE_WIDTH
  const worldHeight = count * PAGE_HEIGHT + (count - 1) * PAGE_GAP_PHONE
  return {
    desktop,
    offsets,
    worldWidth,
    worldHeight,
    minScale: Math.max(240, view.width - PHONE_MARGIN_X) / PAGE_WIDTH,
    maxScale: 1.5,
  }
}

/** Where a page-local point ends up in the world. */
export function toWorld(page: number, point: { x: number; y: number }, layout: PageLayout): { x: number; y: number } {
  const offset = layout.offsets[page] ?? { x: 0, y: 0 }
  return { x: offset.x + point.x, y: offset.y + point.y }
}

/** The point on a box the camera should centre on: where a hand would start writing. */
export function tipOf(placed: Placed): { x: number; y: number } {
  const { rect } = placed
  if (placed.as === 'cells') {
    const cw = rect.w / (placed.cells ?? 8)
    return { x: rect.x + cw * 0.9, y: rect.y + rect.h * 0.56 }
  }
  if (placed.as === 'tick') return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }
  if (placed.as === 'tall') return { x: rect.x + 14, y: rect.y + 18 }
  return { x: rect.x + 12, y: rect.y + rect.h * 0.62 }
}

/** The page a placed box is on. */
function pageOf(paper: Paper, placed: Placed): number {
  for (const page of paper.pages) if (page.places.includes(placed)) return page.index
  return 0
}

/** A box's width in page units, counting a tick's printed option beside it: a square alone is not
 *  what the customer reads, its word is. */
function frameWidth(placed: Placed): number {
  return placed.as === 'tick' ? Math.max(placed.rect.w + 140, 175) : Math.max(placed.rect.w, 160)
}

/**
 * Places the paper across the window.
 *
 * Three cases, in order of how much there is to show:
 * - the whole world fits: centred, so the desk is even on both sides (the reference does this too);
 * - only the page being written on fits: that page centred, and the other page bleeds off an edge;
 * - not even that fits (a phone): clamped to the sheet's own edges, so no desk shows through it.
 */
function placeHorizontally(translate: number, view: View, layout: PageLayout, page: number, scale: number): number {
  const worldWidth = layout.worldWidth * scale
  if (worldWidth <= view.width) return (view.width - worldWidth) / 2
  const pageX = (layout.offsets[page]?.x ?? 0) * scale
  const pageWidth = PAGE_WIDTH * scale
  if (pageWidth <= view.width) return (view.width - pageWidth) / 2 - pageX
  return clamp(translate, view.width - worldWidth - DESK_MARGIN_X, DESK_MARGIN_X)
}

/**
 * Where the camera should be for a given box.
 *
 * `null` for the box: the whole form, fitted and centred, which is what "is this correct?" wants.
 */
export function cameraFor(target: Placed | null, paper: Paper, view: View, layout: PageLayout): Camera {
  const { minScale, maxScale, worldWidth, desktop } = layout

  if (!target) {
    const scale = clamp(minScale, minScale, maxScale)
    const scaledW = worldWidth * scale
    const scaledH = layout.worldHeight * scale
    const x = (view.width - scaledW) / 2
    const y = desktop
      ? DESK_TOP_CLEAR + Math.max(0, (view.height - DESK_TOP_CLEAR - DESK_BOTTOM_CLEAR - scaledH) / 2)
      : DESK_TOP_CLEAR
    return { scale, x: Math.max(x, PHONE_MARGIN_X), y }
  }

  // The scale comes from the box: it should take most of the window's width. It is then held between
  // "a whole page is visible" and "the paper is as large as it is legible".
  const refWidth = desktop ? Math.min(view.width, 960) : view.width
  // A box already wide (a full-width row) does not need to be blown up to fill the window: that would
  // put a single line of the form across a whole screen. The share is a minimum to aim for, and the
  // legible width is the real ceiling.
  const raw = (BOX_SHARE * refWidth) / frameWidth(target)
  const ceiling = Math.max(minScale, Math.min(maxScale, (READABLE_WIDTH / PAGE_WIDTH)))
  const scale = clamp(raw, minScale, ceiling)

  const page = pageOf(paper, target)
  const world = toWorld(page, tipOf(target), layout)
  const centre = toWorld(
    page,
    { x: target.rect.x + (target.as === 'tick' ? 70 : target.rect.w / 2), y: target.rect.y + target.rect.h / 2 },
    layout,
  )

  const targetY = view.height * (desktop ? 0.38 : 0.32)
  let x = view.width / 2 - centre.x * scale
  let y = targetY - centre.y * scale
  x = placeHorizontally(x, view, layout, page, scale)
  // Vertically the box sits at the target line — but a box on the first half of a page is high
  // enough that holding it there would push the masthead up under the caption and cut the top off the
  // sheet. On a desk the whole page is kept in view instead; on a phone the box wins.
  const topMost = DESK_TOP_CLEAR - (layout.offsets[page]?.y ?? 0) * scale
  if (desktop && PAGE_HEIGHT * scale <= view.height - DESK_TOP_CLEAR - DESK_FOOT_CLEAR) {
    y = topMost
  } else {
    y = Math.min(y, topMost)
  }
  void world
  return { scale, x, y }
}

/** Whether a box is on the sheet at all (a form with no pages drawn: a Word document). */
export function onPaper(paper: Paper, key: string | null | undefined): Placed | null {
  if (!key) return null
  return paper.at[key] ?? null
}

/**
 * Which box to look at.
 *
 * In order: the box being asked about; the box an answer has just landed in; otherwise the first
 * question with no answer yet. That last one is what the reference does with its `activeFieldId`, and
 * without it the camera pulled back to the whole sheet at the very first question — the one moment a
 * customer is looking hardest.
 */
export function frameToShow(opts: {
  asked?: string | null
  written?: readonly string[] | null
  paper: Paper
  answered?: ReadonlySet<string>
}): Placed | null {
  const { asked, written, paper, answered } = opts
  const direct = onPaper(paper, asked)
  if (direct) return direct
  for (const key of written ?? []) {
    const placed = onPaper(paper, key)
    if (placed) return placed
  }
  for (const key of paper.order) {
    if (!answered?.has(key)) return onPaper(paper, key)
  }
  return null
}

/** A page's rectangle in the world, for drawing a phone's stack. */
export function pageRect(page: number, layout: PageLayout): Rect {
  const offset = layout.offsets[page] ?? { x: 0, y: 0 }
  return { x: offset.x, y: offset.y, w: PAGE_WIDTH, h: PAGE_HEIGHT }
}

/** For a test and for the read-back: the scale that fits one page across a window. */
export function fitOnePage(view: View): number {
  return Math.max(240, view.width - PHONE_MARGIN_X) / PAGE_WIDTH
}

export { PAGE_RATIO }
