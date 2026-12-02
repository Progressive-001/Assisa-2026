import { resolveFieldGeometry } from '../data/bankForm';
import type { FormField, Point } from '../types/form';
import { pageToWorld, worldToScreen, type CameraTarget, type PageLayout } from './camera';

/** A rectangle on the screen, in pixels. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The "Assisa pilot" tag's size on the screen (its text, padding and border, with a little to spare). */
export const TAG_W = 92;
export const TAG_H = 23;
/** The caption sits in this much of the top of the screen: the tag stays out of it. */
const CAPTION_CLEAR = 84;
/** The label row: the printed name of a box sits just above it, about this high. */
const LABEL_ROW = 16;
const EDGE = 4;

export type TagPlacement = 'inside' | 'below' | 'left' | 'right' | 'above' | 'hidden';

/** Where the tag goes, as the offset of its top-left corner from the cursor's position. 'hidden' means
 *  there is no place that is clear of the form's words (a tight row of tick boxes, a box full of
 *  writing): the pointer is drawn without its tag, which is better than a tag over the words. */
export interface TagSpot {
  placement: TagPlacement;
  left: number;
  top: number;
}

/** A field's box on the screen. */
export function fieldScreenRect(field: FormField, layout: PageLayout, camera: CameraTarget): Rect {
  const geom = resolveFieldGeometry(field);
  const topLeft = worldToScreen(pageToWorld(geom.page, { x: geom.rect.x, y: geom.rect.y }, layout), camera);
  return { x: topLeft.x, y: topLeft.y, w: geom.rect.w * camera.scale, h: geom.rect.h * camera.scale };
}

/** The places on the screen that hold the form's own words around the boxes of a page, as the form
 *  prints them: a box's label is the row just above it, and a tick box's option is written to its
 *  right. The tag never goes over these. (A guess at where a label's text ends would be a guess: the
 *  whole row above the box is kept clear.) */
export function printedWordZones(fields: FormField[], page: number, layout: PageLayout, camera: CameraTarget): Rect[] {
  const zones: Rect[] = [];
  for (const field of fields) {
    if (field.page !== page) continue;
    const box = fieldScreenRect(field, layout, camera);
    const s = camera.scale;
    if (field.type === 'tick') {
      // The option's words: to the right of the box, as wide as its text (about 7 form units a letter).
      const words = (field.tickOptionLabel ?? field.label).length * 7;
      zones.push({ x: box.x + box.w + 2 * s, y: box.y, w: words * s, h: box.h });
      // The row above a group of tick boxes holds the group's own name ("Title (Tick one)").
      zones.push({ x: box.x, y: box.y - LABEL_ROW * s, w: 130 * s, h: LABEL_ROW * s });
    } else {
      zones.push({ x: box.x, y: box.y - LABEL_ROW * s, w: Math.max(box.w, 80 * s), h: LABEL_ROW * s });
    }
  }
  return zones;
}

const overlaps = (a: Rect, b: Rect, pad = 1): boolean =>
  a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;

const within = (inner: Rect, outer: Rect): boolean =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;

/**
 * Where the "Assisa pilot" tag sits beside the pointer. The rule: the tag is never over the form's
 * own words, which are the label row above a box and a tick box's option text.
 *  - A tick box: to the LEFT of the pointer (its words are to the right), else below, above or right.
 *  - Any other box, empty: INSIDE the box, in its empty area to the right of the pointer.
 *  - A box with writing in it: inside, after the writing, if the box has room left; else BELOW it.
 *  - If a place would touch printed words, the next is tried; the caption and the screen's edges are
 *    kept clear too. If none is clear, there is no tag (`hidden`).
 */
export function cursorTagSpot(input: {
  /** The pointer's position on the screen. */
  tip: Point;
  /** The box being written, on the screen. */
  box: Rect;
  tick: boolean;
  /** How wide the writing already in the box is, on the screen. A box that cannot take a tag beside
   *  its writing (a signature, cells) says its whole width. */
  inkWidth: number;
  /** The printed words to keep clear (see `printedWordZones`). */
  avoid: Rect[];
  viewport: { width: number; height: number };
}): TagSpot {
  const { tip, box, tick, inkWidth, avoid, viewport } = input;
  const screen: Rect = { x: EDGE, y: CAPTION_CLEAR, w: viewport.width - 2 * EDGE, h: viewport.height - CAPTION_CLEAR - EDGE };
  const tag = (x: number, y: number): Rect => ({ x, y, w: TAG_W, h: TAG_H });
  const candidates: Array<{ placement: TagPlacement; rect: Rect }> = [];

  if (tick) {
    candidates.push({ placement: 'left', rect: tag(tip.x - 16 - TAG_W, tip.y - TAG_H / 2) });
    candidates.push({ placement: 'below', rect: tag(tip.x - TAG_W / 2, box.y + box.h + 4) });
    candidates.push({ placement: 'below', rect: tag(box.x + box.w - TAG_W, box.y + box.h + 4) });
    candidates.push({ placement: 'below', rect: tag(box.x, box.y + box.h + 4) });
    candidates.push({ placement: 'above', rect: tag(tip.x - TAG_W / 2, box.y - 4 - TAG_H) });
    candidates.push({ placement: 'right', rect: tag(box.x + box.w + 8, box.y + box.h + 2) });
  } else {
    // Inside the box, after the pointer and after any writing. A tall box (an address) keeps the tag on
    // its first line.
    const x = Math.max(tip.x + 10, box.x + inkWidth + 12);
    const y = box.h >= TAG_H + 4 ? box.y + Math.min(box.h - TAG_H, (box.h - TAG_H) / 2 + 2) : box.y;
    if (box.h >= TAG_H + 2) {
      const inside = tag(x, box.h > TAG_H * 2.2 ? box.y + 4 : y);
      if (within(inside, { x: box.x, y: box.y, w: box.w, h: box.h })) candidates.push({ placement: 'inside', rect: inside });
    }
    candidates.push({ placement: 'below', rect: tag(Math.max(box.x, tip.x - 20), box.y + box.h + 3) });
    candidates.push({ placement: 'right', rect: tag(box.x + box.w + 6, box.y + (box.h - TAG_H) / 2) });
    candidates.push({ placement: 'left', rect: tag(box.x - TAG_W - 6, box.y + (box.h - TAG_H) / 2) });
  }

  const free = (rect: Rect) => within(rect, screen) && !avoid.some((zone) => overlaps(rect, zone));
  const chosen = candidates.find((c) => free(c.rect));
  if (!chosen) return { placement: 'hidden', left: 0, top: 0 };
  return { placement: chosen.placement, left: chosen.rect.x - tip.x, top: chosen.rect.y - tip.y };
}
