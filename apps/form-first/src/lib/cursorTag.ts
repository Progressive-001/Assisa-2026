import type { Point } from '../types/form';

/** Where the "Assisa pilot" tag sits beside the pointer. The rule: the tag never sits where form text is.
 *  - A tick box: the option's words are to its right, so the tag goes to the LEFT of the pointer.
 *  - Any other box: the tag goes ABOVE the pointer, off the box and the line being written.
 *  - Near the top of the screen (under the caption) it goes BELOW instead; a tick box near the left edge
 *    goes above instead of to the left. */
export type TagPlacement = 'left' | 'above' | 'below';
export function cursorTagPlacement(position: Point, centerInSmallBox: boolean): TagPlacement {
  if (centerInSmallBox) return position.x < 150 ? (position.y < 90 ? 'below' : 'above') : 'left';
  return position.y < 90 ? 'below' : 'above';
}
