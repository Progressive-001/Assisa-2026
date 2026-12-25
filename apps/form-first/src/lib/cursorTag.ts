import type { Point } from '../types/form';

/** A rectangle on the screen, in pixels. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The "Assisa pilot" tag's size on the screen: its width with a little to spare, and its real height
 *  (a 15 px line, 2 px of padding above and below, and a 1 px border), so it sits flush on the arrow. */
export const TAG_W = 92;
export const TAG_H = 21;
/** The tag starts this far in from the arrow's left side, under the foot of the arrow. */
const TAG_INSET = 8;
/** The tag keeps this far from the screen's edges. */
const EDGE = 4;

/** The pointer's arrow as it is drawn, measured from the cursor's position: 20 px wide and 22 px tall.
 *  On a tick box the arrow is centred on the box; on any other box its tip is up and to the left. */
export function arrowRect(onTick: boolean): Rect {
  return onTick ? { x: -10, y: -11, w: 20, h: 22 } : { x: -20, y: -8, w: 20, h: 22 };
}

/** The typing cursor (a capital "I", drawn 16 px wide and 28 px tall) as it sits while she writes in a
 *  text box: centred on the box's point, side to side and up and down. */
export function beamRect(): Rect {
  return { x: -8, y: -14, w: 16, h: 28 };
}

/** Which shape her cursor is: the typing cursor while she writes into a text box, the arrow at every
 *  other time (moving, waiting, ticking a box). */
export type CursorShape = 'arrow' | 'beam';
export function cursorShape(input: { writing: boolean; tick: boolean }): CursorShape {
  return input.writing && !input.tick ? 'beam' : 'arrow';
}

export type TagPlacement = 'below' | 'above';

/** Where the tag goes, as the offset of its top-left corner from the cursor's position. */
export interface TagSpot {
  placement: TagPlacement;
  left: number;
  top: number;
}

/**
 * Where the "Assisa pilot" tag sits: on the bottom edge of the pointer, so the two read as one thing
 * and move as one. It is the same place on every box.
 *  - At the foot of the screen, where it would be cut off, it sits on the pointer's top edge instead.
 *  - Near a side of the screen it slides in, so the whole tag is always on the screen.
 */
export function cursorTagSpot(input: {
  /** The cursor's position on the screen. */
  tip: Point;
  /** The pointer is on a tick box (its arrow is centred there). */
  tick: boolean;
  /** Her cursor is the typing cursor (it has its own rectangle). The arrow when left out. */
  shape?: CursorShape;
  viewport: { width: number; height: number };
  /** The cursor is drawn this many times larger (a phone's small page): the spot is in the cursor's own units, so it grows with it. */
  scale?: number;
}): TagSpot {
  const { tick, shape = 'arrow' } = input;
  const scale = input.scale && input.scale > 0 ? input.scale : 1;
  const tip = { x: input.tip.x / scale, y: input.tip.y / scale };
  const viewport = { width: input.viewport.width / scale, height: input.viewport.height / scale };
  const arrow = shape === 'beam' ? beamRect() : arrowRect(tick);
  const x = Math.max(EDGE, Math.min(tip.x + arrow.x + TAG_INSET, viewport.width - EDGE - TAG_W));
  const left = x - tip.x;
  const bottomEdge = arrow.y + arrow.h;
  if (tip.y + bottomEdge + TAG_H <= viewport.height - EDGE) return { placement: 'below', left, top: bottomEdge };
  return { placement: 'above', left, top: arrow.y - TAG_H };
}
