// The phone's view of the /try form (the design boards PhoneFill, PhoneZoom): the whole page fits the screen's width, small,
// and the customer pinches to zoom and drags to move. These are the sums only: where the page sits for a view, what each
// move does to the view, and the small map in the corner. No screen and no events here.
import { clamp } from './camera';

/** At or under this width the screen is a phone. */
export const PHONE_MAX_WIDTH = 760;
/** The page keeps this far from each side of the screen. */
export const PHONE_SIDE = 16;
/** How tall the bank's bar and a one-line question are together on a phone (the board's 69 and 76). The whole page is sized as if
 *  her line were this tall, so a longer line moves the page down a little but never makes it smaller. */
export const PHONE_HEAD = 145;
/** The page starts this far under her line: the row of page and zoom buttons (44) and the gap under it (10). */
export const PHONE_TOP_GAP = 54;
/** The small note under the whole page (30) and the gap above it (10). */
export const PHONE_NOTE_ROOM = 40;
/** The answer bar's top edge, from the foot of the screen: its 16px margin, its 60px and a little air. */
export const PHONE_BAR_TOP_FROM_BOTTOM = 84;
/** Room kept clear above the bar for the small note and the "Try:" chip when a box is brought into view. */
const ABOVE_BAR = 70;
/** The page is never drawn larger than this (screen pixels for one pixel of the page), unless it already is. */
export const PHONE_MAX_SCALE = 1.6;
/** One tap of "Zoom in" or "Zoom out" multiplies the size by this. */
export const PHONE_ZOOM_STEP = 1.6;
/** The map in the corner is this wide (inside its border). */
export const PHONE_MAP_WIDTH = 54;
/** A page drawn this close to its whole-page size counts as whole. */
const WHOLE_EPSILON = 0.002;

export interface PhoneSpace {
  /** The part of the screen the page moves in: its left and right edges (the side margins) and its top edge. */
  left: number;
  right: number;
  top: number;
  /** The foot of the screen, and the top of the answer bar (a page can be moved up until its foot is here). */
  bottom: number;
  barTop: number;
  /** The page's own size, and how it is drawn when it is whole: the scale that fits it. */
  pageW: number;
  pageH: number;
  fitScale: number;
  maxScale: number;
}

/** Where the page is: its top-left corner on the screen, and how large it is drawn (screen pixels per page pixel). */
export interface View {
  scale: number;
  tx: number;
  ty: number;
}

export interface BoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The part of the screen a phone gives the page, for a page this size and a bar and line this high. */
export function phoneSpace(options: { viewportWidth: number; viewportHeight: number; headBottom: number; pageW: number; pageH: number }): PhoneSpace {
  const { viewportWidth, viewportHeight, headBottom, pageW, pageH } = options;
  const top = headBottom + PHONE_TOP_GAP;
  const barTop = viewportHeight - PHONE_BAR_TOP_FROM_BOTTOM;
  // The whole page fits both ways: its width is the screen's less the margins, unless the page would then run into the bar (with
  // her line one line tall: see PHONE_HEAD).
  const room = Math.max(0, barTop - (PHONE_HEAD + PHONE_TOP_GAP) - PHONE_NOTE_ROOM);
  const width = Math.max(200, Math.min(viewportWidth - PHONE_SIDE * 2, (room * pageW) / pageH));
  const fitScale = width / pageW;
  return {
    left: PHONE_SIDE,
    right: viewportWidth - PHONE_SIDE,
    top,
    bottom: viewportHeight,
    barTop,
    pageW,
    pageH,
    fitScale,
    maxScale: Math.max(PHONE_MAX_SCALE, fitScale),
  };
}

/** How wide the whole page is drawn. */
export function wholeWidth(space: PhoneSpace): number {
  return space.pageW * space.fitScale;
}

/** The page whole: centred in the width, its top at the top. */
export function wholeView(space: PhoneSpace): View {
  return { scale: space.fitScale, tx: (space.left + space.right - wholeWidth(space)) / 2, ty: space.top };
}

export function isWhole(space: PhoneSpace, view: View): boolean {
  return view.scale <= space.fitScale + WHOLE_EPSILON;
}

/** A view kept where it may be: not smaller than whole, not larger than the limit, and never moved so far that the page leaves the screen. */
export function clampView(space: PhoneSpace, view: View): View {
  const scale = clamp(view.scale, space.fitScale, space.maxScale);
  if (scale <= space.fitScale + WHOLE_EPSILON) return wholeView(space);
  const w = space.pageW * scale;
  const h = space.pageH * scale;
  const frameW = space.right - space.left;
  const tx = w <= frameW ? space.left + (frameW - w) / 2 : clamp(view.tx, space.right - w, space.left);
  const ty = h <= space.barTop - space.top ? space.top : clamp(view.ty, space.barTop - h, space.top);
  return { scale, tx, ty };
}

/** The page moved by a drag. */
export function panBy(space: PhoneSpace, view: View, dx: number, dy: number): View {
  return clampView(space, { ...view, tx: view.tx + dx, ty: view.ty + dy });
}

/** A new size, with the point of the page that is under (ax, ay) kept under it. */
export function zoomAbout(space: PhoneSpace, view: View, scale: number, ax: number, ay: number): View {
  const next = clamp(scale, space.fitScale, space.maxScale);
  const px = (ax - view.tx) / view.scale;
  const py = (ay - view.ty) / view.scale;
  return clampView(space, { scale: next, tx: ax - px * next, ty: ay - py * next });
}

/** One tap of a zoom button: a step in or out (a step out that reaches the whole page lands on it). */
export function zoomStep(space: PhoneSpace, view: View, direction: 1 | -1, ax: number, ay: number): View {
  const scale = direction > 0 ? view.scale * PHONE_ZOOM_STEP : view.scale / PHONE_ZOOM_STEP;
  return zoomAbout(space, view, scale, ax, ay);
}

export interface Finger {
  x: number;
  y: number;
}

/** Two fingers: the page is stretched by how much they moved apart, and follows where their middle went. */
export function pinchView(space: PhoneSpace, start: View, from: [Finger, Finger], to: [Finger, Finger]): View {
  const gap = (a: Finger, b: Finger) => Math.hypot(a.x - b.x, a.y - b.y);
  const before = Math.max(1, gap(from[0], from[1]));
  const after = Math.max(1, gap(to[0], to[1]));
  const scale = clamp(start.scale * (after / before), space.fitScale, space.maxScale);
  const fromMid = { x: (from[0].x + from[1].x) / 2, y: (from[0].y + from[1].y) / 2 };
  const toMid = { x: (to[0].x + to[1].x) / 2, y: (to[0].y + to[1].y) / 2 };
  const px = (fromMid.x - start.tx) / start.scale;
  const py = (fromMid.y - start.ty) / start.scale;
  return clampView(space, { scale, tx: toMid.x - px * scale, ty: toMid.y - py * scale });
}

/** Where a box of the page (in page pixels) is on the screen for this view. */
export function boxOnScreen(view: View, box: BoxRect): BoxRect {
  return { x: view.tx + box.x * view.scale, y: view.ty + box.y * view.scale, w: box.w * view.scale, h: box.h * view.scale };
}

/** The view moved only as far as it needs to bring a box into sight (between her line and the bar), or left as it is when it is in sight. */
export function showBox(space: PhoneSpace, view: View, box: BoxRect): View {
  const on = boxOnScreen(view, box);
  const top = space.top + 8;
  const bottom = space.bottom - PHONE_BAR_TOP_FROM_BOTTOM - ABOVE_BAR;
  const left = space.left + 8;
  const right = space.right - 8;
  let dx = 0;
  let dy = 0;
  if (on.x < left || on.x + on.w > right) dx = (left + right) / 2 - (on.x + on.w / 2);
  if (on.y < top || on.y + on.h > bottom) dy = (top + bottom) / 2 - (on.y + on.h / 2);
  if (dx === 0 && dy === 0) return view;
  return clampView(space, { ...view, tx: view.tx + dx, ty: view.ty + dy });
}

/** The part of the screen that shows the page: the page itself when whole, the whole width and height when zoomed. */
export function frameFor(space: PhoneSpace, view: View): BoxRect {
  if (isWhole(space, view)) return { x: view.tx, y: space.top, w: wholeWidth(space), h: space.pageH * space.fitScale };
  return { x: space.left, y: space.top, w: space.right - space.left, h: space.bottom - space.top };
}

/** The small map: its size, and the part of the page on the screen as a box inside it. */
export function mapFor(space: PhoneSpace, view: View, width: number = PHONE_MAP_WIDTH): { w: number; h: number; box: BoxRect } {
  const k = width / space.pageW;
  const x0 = clamp((space.left - view.tx) / view.scale, 0, space.pageW);
  const x1 = clamp((space.right - view.tx) / view.scale, 0, space.pageW);
  const y0 = clamp((space.top - view.ty) / view.scale, 0, space.pageH);
  const y1 = clamp((space.bottom - view.ty) / view.scale, 0, space.pageH);
  return { w: width, h: space.pageH * k, box: { x: x0 * k, y: y0 * k, w: (x1 - x0) * k, h: (y1 - y0) * k } };
}
