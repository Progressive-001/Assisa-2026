// The camera on the paper.
//
// Form-first draws the bank's whole A4 sheet at its true proportion, and the boxes on it are recorded
// as fractions of the page (the demo form is drawn from them; an uploaded form's boxes are read off
// it). This turns "the box she is asking about" into a scale and a position, so the sheet fills the
// screen and the box in question sits where the eye already is.
//
// Why it exists: fitting a whole A4 page into a laptop's height gives 470px of paper — a form a
// customer cannot read. The page is instead drawn at the size it is printed at (scaled to the screen
// it is on) and moved, so the box being filled is large and in the middle of the paper's window.
//
// Kept apart from the screen so the arithmetic can be checked without a browser.

import type { Box, Place } from '../../types'

/** Where the paper is on the page: which sheet, and the part of it to show. */
export type SheetFrame = { page: number; box: Box }

/** How large the paper is drawn, in screen pixels, and where it sits. */
export type Camera = {
  /** Screen pixels per page unit (a box's `w` of 1 is the page's full width). */
  scale: number
  /** The paper's top-left corner, in the window. */
  left: number
  top: number
  /** The paper's size on screen. */
  width: number
  height: number
}

/** The window the paper is drawn in, in screen pixels. */
export type Viewfinder = { width: number; height: number }

/**
 * How much of the window's width one box should take when she is asking about it. A little under
 * three-quarters: the box is large and its label is readable, and enough paper around it shows that
 * it is a page and where on the page it is.
 */
export const BOX_SHARE = 0.72

/**
 * The largest the paper is ever drawn (its width in pixels). A printed A4 is legible from about this
 * size, and past it the customer is looking at two boxes with no idea where on the form they are —
 * the sheet stops being a form and becomes a form field. Measured from what a person can read: at
 * 1071px across, the form's small print is ~13px, which is this screen's smallest comfortable line.
 */
export const READABLE_WIDTH = 1071

/** The most it is enlarged on a small screen, as a share of the window: a box still fills most of a
 *  phone, but the page's edge stays in view. */
const PHONE_OVERSCAN = 1.6

/** Enough space round the sheet that it reads as paper on a desk, and not as the window's edge. */
const DESK_MARGIN_X = 28
const DESK_MARGIN_TOP = 20

/**
 * The largest scale at which the whole page still fits across the window, less a margin at each side.
 * This is the floor: the camera never pulls back further than showing one whole page, so a customer
 * who is lost can always see the extent of the form.
 */
export function fitScale(view: Viewfinder, pageRatio: number): number {
  // A whole page, across or down, whichever it is that runs out first. `scale` is the page's width
  // on screen, so the height it needs is `scale * pageRatio`.
  const across = view.width - DESK_MARGIN_X * 2
  const down = (view.height - DESK_MARGIN_TOP) / pageRatio
  return Math.max(60, Math.min(across, down))
}

/**
 * The camera for a frame on the paper: the box she is asking about, drawn at `BOX_SHARE` of the
 * window's width, kept inside the sheet (so no white space appears where the page ends).
 *
 * `frame` of nothing means the whole page: it fits, centred.
 */
export function cameraFor(frame: SheetFrame | null, view: Viewfinder, pageRatio: number): Camera {
  const fit = fitScale(view, pageRatio)
  const fullHeight = view.width * pageRatio
  if (!frame) {
    const height = Math.min(fullHeight, view.height - DESK_MARGIN_TOP)
    const scale = height / pageRatio
    return {
      scale,
      left: (view.width - scale) / 2,
      top: Math.max(DESK_MARGIN_TOP / 2, (view.height - height) / 2),
      width: scale,
      height,
    }
  }

  const { box } = frame
  // The scale that gives the box the share of the window's width it should have — but never so far
  // out that the page leaves the window, and never past the sheet's own legibility ceiling.
  const ceiling = Math.max(fit, Math.min(READABLE_WIDTH, view.width * PHONE_OVERSCAN))
  const asked = box.w > 0.001 ? (view.width * BOX_SHARE) / box.w : fit
  const scale = Math.min(ceiling, Math.max(fit, asked))
  const height = scale * pageRatio
  const width = scale

  // The box's middle, in screen pixels at this scale, placed where the paper's window wants it:
  // a little above the middle, because the answer row and the strip sit under it.
  const cx = (box.x + box.w / 2) * scale
  const cy = (box.y + box.h / 2) * height
  const wantX = view.width / 2
  const wantY = view.height * 0.42

  // Keep the sheet's own edges from showing: the paper never leaves a gap at the left, right or top
  // unless it is smaller than the window.
  // A sheet that fits across the window is centred: there is room to see whole lines, so there is
  // nothing to be gained by pushing it about. A wider one follows the box, held against its own
  // edges — the desk never shows through the middle of the paper.
  const slackX = view.width - width
  const slackY = view.height - height
  const left = slackX >= 0 ? slackX / 2 : clamp(wantX - cx, slackX, 0)
  const top = clamp(wantY - cy, Math.min(0, slackY), Math.max(0, slackY))

  return { scale, left, top, width, height }
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/** The part of the paper a field is written in, from its place on the real form. */
export function frameOf(place: Place | undefined, page: number): SheetFrame | null {
  if (!place) return null
  return { page: place.page ?? page, box: place.box }
}

/**
 * Which box the camera should be looking at.
 *
 * In order of what the customer needs: the box she is asking about now (so they see where the answer
 * goes before they give it); otherwise the box an answer just landed in (so they see it written); and
 * with neither, the whole page.
 */
export function frameToShow(params: {
  asked: string | null
  written: readonly string[] | null
  places: Record<string, Place | undefined>
  /** The form's questions in the order they are asked, and what has been answered so far: so the
   *  camera has somewhere to look at the very first question, when nothing is being "asked" yet. */
  order?: readonly string[]
  answered?: ReadonlySet<string>
}): SheetFrame | null {
  const { asked, written, places, order = [], answered = new Set<string>() } = params
  if (asked && places[asked]) return frameOf(places[asked], 0)
  // Nothing said yet (the greeting, the name): the box she is about to ask about is the first one
  // with nothing in it. Without this the camera pulled back to the whole sheet for the first
  // question — the one moment the customer is looking hardest.
  const next = order.find((key) => !answered.has(key) && places[key])
  if (next) return frameOf(places[next], 0)
  for (const key of written ?? []) if (places[key]) return frameOf(places[key], 0)
  return null
}
