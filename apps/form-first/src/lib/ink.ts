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
  /** A lowercase letter's width, as a share of the writing's size, taken a little wide to be safe. */
  letterWidth: number;
  /** A capital's width: Caveat's capitals are about 0.50-0.53 em, much wider than its lowercase. */
  capitalWidth: number;
  /** A digit's width. */
  digitWidth: number;
  /** A space's width. */
  spaceWidth: number;
  /** Always wrap (a box meant for several lines), never a single line. */
  alwaysWrap: boolean;
}

export const TEXT_INK: InkOptions = { base: 22, min: 11, lineHeight: 1.15, padX: 16, padY: 2, letterWidth: 0.42, capitalWidth: 0.54, digitWidth: 0.46, spaceWidth: 0.26, alwaysWrap: false };
export const AREA_INK: InkOptions = { base: 21, min: 11, lineHeight: 1.25, padX: 16, padY: 8, letterWidth: 0.42, capitalWidth: 0.54, digitWidth: 0.46, spaceWidth: 0.26, alwaysWrap: true };

/** How wide the text is at size 1, by the kind of each letter: capitals, digits, spaces and lowercase
 *  each have their own width (a name in capitals is far wider than the same name in lowercase). */
export function inkWidthEm(text: string, options: InkOptions = TEXT_INK): number {
  let em = 0;
  for (const ch of text) {
    if (ch === ' ') em += options.spaceWidth;
    else if (/\d/.test(ch)) em += options.digitWidth;
    else if (ch !== ch.toLowerCase() && ch === ch.toUpperCase()) em += options.capitalWidth;
    else em += options.letterWidth;
  }
  return em;
}

/** Measures the text in pixels at a size, with the real font. Given by the screen when it has one. */
export type InkMeasure = (text: string, size: number) => number;

/** The text's width at a size: measured with the real font when there is a measure, else estimated. */
export function inkWidth(text: string, size: number, options: InkOptions = TEXT_INK, measure?: InkMeasure): number {
  const measured = measure?.(text, size);
  return measured !== undefined && Number.isFinite(measured) && measured > 0 ? measured : inkWidthEm(text, options) * size;
}

/** How many lines a text needs at a size, allowing a little for a word that does not fit the line's end. */
function linesAt(text: string, size: number, boxW: number, options: InkOptions, measure?: InkMeasure): number {
  const room = Math.max(20, boxW - options.padX) * 0.92;
  return Math.max(1, Math.ceil(inkWidth(text, size, options, measure) / room));
}

/** The biggest writing that fits the box: one line if it can, else wrapped. */
export function fitInk(text: string, boxW: number, boxH: number, options: InkOptions = TEXT_INK, measure?: InkMeasure): InkFit {
  const height = Math.max(0, boxH - options.padY);
  for (let size = options.base; size >= options.min; size -= 1) {
    const lines = linesAt(text, size, boxW, options, measure);
    if (lines === 1 && !options.alwaysWrap) return { fontSize: size, wrap: false };
    if (lines * size * options.lineHeight <= height) return { fontSize: size, wrap: lines > 1 || options.alwaysWrap };
  }
  // Nothing fits, even at the smallest size: write it small and let the box hold what it can.
  return { fontSize: options.min, wrap: linesAt(text, options.min, boxW, options, measure) > 1 || options.alwaysWrap };
}

// One canvas context, made once. Under jsdom (no canvas) it is looked for once, without asking jsdom
// for a canvas it would only complain about, and the estimate above is used for good.
let context: CanvasRenderingContext2D | null | undefined;
// The real-font measures already made, by font. A font is "ready" once the probe saw it; a font that was
// not ready is tried again only after the page's fonts finish loading, never on every render.
const measures = new Map<string, InkMeasure | null>();
let watchingFonts = false;

function canvasContext(): CanvasRenderingContext2D | null {
  if (context !== undefined) return context;
  context = null;
  try {
    if (typeof document === 'undefined' || /jsdom/i.test(navigator.userAgent)) return null;
    context = document.createElement('canvas').getContext('2d');
  } catch {
    context = null;
  }
  return context;
}

/** Makes the "not ready" answers forgotten when fonts finish loading, so the next measure looks again. */
function watchFonts() {
  if (watchingFonts) return;
  watchingFonts = true;
  try {
    document.fonts?.addEventListener?.('loadingdone', () => {
      for (const [key, value] of measures) if (value === null) measures.delete(key);
    });
  } catch {
    /* no font events: a font that was not ready is looked at again after a reload */
  }
}

/** A measure that uses the real handwriting font on a canvas, when the browser has the font ready.
 *  Otherwise nothing: the estimate above is used. The answer is kept, so a box on the page costs one
 *  look at the font, not three measurements on every keystroke. */
export function realFontMeasure(family = 'Caveat', weight = 600): InkMeasure | undefined {
  const key = `${weight} ${family}`;
  const kept = measures.get(key);
  if (kept !== undefined) return kept ?? undefined;
  const ctx = canvasContext();
  if (!ctx) {
    measures.set(key, null);
    return undefined;
  }
  watchFonts();
  try {
    // Is the font really there? With it missing, the browser measures in the fallback font, which says
    // nothing about the handwriting: the two measures are then the same, and the estimate is used.
    const probe = 'Mmwiloq0123';
    ctx.font = `${weight} 40px monospace`;
    const fallback = ctx.measureText(probe).width;
    ctx.font = `${weight} 40px ${family}, monospace`;
    const real = ctx.measureText(probe).width;
    if (!(real > 0) || real === fallback) {
      measures.set(key, null);
      return undefined;
    }
    const measure: InkMeasure = (text, size) => {
      ctx.font = `${weight} ${size}px ${family}, monospace`;
      return ctx.measureText(text).width;
    };
    measures.set(key, measure);
    return measure;
  } catch {
    measures.set(key, null);
    return undefined;
  }
}

/** For tests: forget what was looked at. */
export function resetRealFontMeasure() {
  context = undefined;
  watchingFonts = false;
  measures.clear();
}
