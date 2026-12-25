// The /try demo's page (the `topBar` layout): one page at a time, as wide as the design draws it, centred, with its top
// edge a fixed way under her line. The camera only ever moves it up and down, to keep the box she is on in view between
// her line and the answer bar. It never zooms into a box. The numbers are the design boards' own (Upload4, TabletFill).
import { resolveFieldGeometry } from '../data/bankForm';
import type { FormDefinition, FormField } from '../types/form';
import { clamp, type CameraTarget, type PageLayout } from './camera';
import { PHONE_MAX_WIDTH, PHONE_TOP_GAP, phoneSpace, wholeView, type PhoneSpace } from './phoneZoom';

/** The page is at most this wide (the design's paper). */
export const FIT_MAX_WIDTH = 820;
/** At or under this width the strip of pages lies above the page (the design's tablet), instead of beside it. */
export const FIT_TABLET_MAX = 1040;
/** The page's top edge sits this far under her line on a laptop; under the strip of pages (66 + 20) on a tablet. */
export const FIT_TOP_GAP_DESKTOP = 44;
export const FIT_TOP_GAP_TABLET = 86;
/** The design's bar and the room above it for the small note and the "Try:" chip, and for the tag under a box. */
const BAR_TOP_FROM_BOTTOM = 84;
const ABOVE_BAR = 140;
/** Room kept clear under her line (and the strip, on a tablet) when the page has been moved up. */
const BELOW_HEAD = 16;

export interface FitSpec {
  /** The page shown (0-based). */
  page: number;
  /** The page's width on screen. */
  width: number;
  /** Where the page's top edge rests: the page at the start, before it has had to move up. */
  restTop: number;
  /** The visible band the box she is on is kept inside. */
  windowTop: number;
  windowBottom: number;
  /** A phone (at most 760 wide): the whole page small, zoomed and moved by the customer (lib/phoneZoom.ts). Its space. */
  phone?: PhoneSpace;
}

/** A page's own size in pixels. */
export function pageSize(form: FormDefinition, page: number): { w: number; h: number } {
  const pageCount = Math.max(1, form.pageCount);
  const index = clamp(Math.round(page) || 0, 0, pageCount - 1);
  const dims = form.pdfData?.pageDimensions[index];
  return { w: dims?.width ?? form.pageWidth, h: dims?.height ?? form.pageHeight };
}

/** What the screen draws and where, for a screen of this size and a bar and line of this height. */
export function fitSpecFor(options: { viewportWidth: number; viewportHeight: number; headBottom: number; page: number; pageSize?: { w: number; h: number } }): FitSpec {
  const { viewportWidth, viewportHeight, headBottom, page } = options;
  if (viewportWidth <= PHONE_MAX_WIDTH && options.pageSize) {
    const phone = phoneSpace({ viewportWidth, viewportHeight, headBottom, pageW: options.pageSize.w, pageH: options.pageSize.h });
    return { page, width: phone.pageW * phone.fitScale, restTop: headBottom + PHONE_TOP_GAP, windowTop: phone.top, windowBottom: phone.barTop, phone };
  }
  const tablet = viewportWidth <= FIT_TABLET_MAX;
  const side = tablet ? 40 : 32;
  const width = Math.min(FIT_MAX_WIDTH, Math.max(280, viewportWidth - side * 2));
  const restTop = headBottom + (tablet ? FIT_TOP_GAP_TABLET : FIT_TOP_GAP_DESKTOP);
  return {
    page,
    width,
    restTop,
    windowTop: headBottom + (tablet ? FIT_TOP_GAP_TABLET : BELOW_HEAD),
    windowBottom: viewportHeight - BAR_TOP_FROM_BOTTOM - ABOVE_BAR,
  };
}

/** One page alone, its width fitted: the page keeps offset (0, 0), as the read-back's layout does. */
export function fitLayout(form: FormDefinition, width: number, page: number): PageLayout {
  const pageCount = Math.max(1, form.pageCount);
  const { w: pageW, h: pageH } = pageSize(form, page);
  const scale = width / pageW;
  return {
    isDesktop: true,
    pageOffsets: Array.from({ length: pageCount }, () => ({ x: 0, y: 0 })),
    worldWidth: pageW,
    worldHeight: pageH,
    minScale: scale,
    maxScale: scale,
  };
}

/** The page centred, and moved up only as far as the box she is on needs, with room to spare. */
export function fitCameraTarget(options: { layout: PageLayout; viewportWidth: number; fit: FitSpec; activeField: FormField | null }): CameraTarget {
  const { layout, viewportWidth, fit, activeField } = options;
  // A phone shows the whole page, and what the customer does with it moves it (lib/phoneZoom.ts): the box she is on never does.
  if (fit.phone) {
    const whole = wholeView(fit.phone);
    return { scale: whole.scale, translateX: whole.tx, translateY: whole.ty, scrollable: false };
  }
  const scale = layout.minScale;
  const translateX = (viewportWidth - layout.worldWidth * scale) / 2;
  let translateY = fit.restTop;
  if (activeField && activeField.page === fit.page) {
    const { rect } = resolveFieldGeometry(activeField);
    const top = rect.y * scale;
    const bottom = (rect.y + rect.h) * scale;
    const highest = fit.windowBottom - bottom;
    if (highest < fit.restTop) {
      const lowest = fit.windowTop - top;
      const middle = (fit.windowTop + fit.windowBottom) / 2 - (top + bottom) / 2;
      translateY = Math.min(fit.restTop, clamp(middle, Math.min(lowest, highest), highest));
    }
  }
  return { scale, translateX, translateY, scrollable: false };
}
