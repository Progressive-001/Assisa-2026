// The handwriting on a text box has to fit the box. A long answer (a home address on a short line) is
// first drawn smaller, then wrapped onto a second or third line if the box is tall enough. Nothing is
// ever cut off at the bottom while a smaller size would have fitted. Pure: no browser needed.

export interface InkFit {
  /** The size of the writing, in pixels of the form's own page. */
  fontSize: number;
  /** One line (false) or wrapped onto as many lines as the box holds (true). */
  wrap: boolean;
}

export interface InkOptions {
  /** The size when the answer is short. */
  base: number;
  /** The smallest size still readable on the page. */
  min: number;
  lineHeight: number;
  /** Sideways room the box keeps (padding left and right). */
  padX: number;
  /** Height the box keeps (padding top and bottom). */
  padY: number;
  /** The handwriting's average letter width, as a share of its size, taken a little wide to be safe. */
  letterWidth: number;
  /** Always wrap (a box meant for several lines), never a single line. */
  alwaysWrap: boolean;
}

export const TEXT_INK: InkOptions = { base: 22, min: 11, lineHeight: 1.15, padX: 16, padY: 2, letterWidth: 0.42, alwaysWrap: false };
export const AREA_INK: InkOptions = { base: 21, min: 11, lineHeight: 1.25, padX: 16, padY: 8, letterWidth: 0.42, alwaysWrap: true };

/** How many lines a text needs at a size, allowing a little for a word that does not fit the line's end. */
function linesAt(length: number, size: number, boxW: number, options: InkOptions): number {
  const room = Math.max(20, boxW - options.padX) * 0.92;
  return Math.max(1, Math.ceil((length * options.letterWidth * size) / room));
}

/** The biggest writing that fits the box: one line if it can, else wrapped. */
export function fitInk(text: string, boxW: number, boxH: number, options: InkOptions = TEXT_INK): InkFit {
  const length = text.length;
  const height = Math.max(0, boxH - options.padY);
  for (let size = options.base; size >= options.min; size -= 1) {
    const lines = linesAt(length, size, boxW, options);
    if (lines === 1 && !options.alwaysWrap) return { fontSize: size, wrap: false };
    if (lines * size * options.lineHeight <= height) return { fontSize: size, wrap: lines > 1 || options.alwaysWrap };
  }
  // Nothing fits, even at the smallest size: write it small and let the box hold what it can.
  return { fontSize: options.min, wrap: linesAt(length, options.min, boxW, options) > 1 || options.alwaysWrap };
}
