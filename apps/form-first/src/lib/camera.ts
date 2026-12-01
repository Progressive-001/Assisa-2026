import { resolveFieldGeometry } from '../data/bankForm';
import type { FormDefinition, FormField, Point } from '../types/form';

export const DESKTOP_BREAKPOINT = 900;
export const PAGE_GAP_PHONE = 20;
export const PAGE_GAP_DESKTOP = 24;

export interface PageLayout {
  isDesktop: boolean;
  pageOffsets: Point[];
  worldWidth: number;
  worldHeight: number;
  minScale: number;
  maxScale: number;
}

export interface CameraTarget {
  scale: number;
  translateX: number;
  translateY: number;
  scrollable: boolean;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Computes the 2D layout of pages in world space:
 * - Phone (<900px): pages stacked vertically
 * - Desktop (>=900px): two pages side by side (rows of 2)
 */
export function computePageLayout(
  form: FormDefinition,
  viewportWidth: number,
  viewportHeight: number
): PageLayout {
  const isDesktop = viewportWidth >= DESKTOP_BREAKPOINT;
  const pageCount = Math.max(1, form.pageCount);
  const pageOffsets: Point[] = [];

  let worldWidth = form.pageWidth;
  let worldHeight = form.pageHeight;

  if (isDesktop && pageCount > 1) {
    const cols = 2;
    const rows = Math.ceil(pageCount / cols);
    worldWidth = cols * form.pageWidth + (cols - 1) * PAGE_GAP_DESKTOP;
    worldHeight = rows * form.pageHeight + (rows - 1) * PAGE_GAP_DESKTOP;

    for (let i = 0; i < pageCount; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      pageOffsets.push({
        x: col * (form.pageWidth + PAGE_GAP_DESKTOP),
        y: row * (form.pageHeight + PAGE_GAP_DESKTOP),
      });
    }
  } else {
    worldWidth = form.pageWidth;
    worldHeight = pageCount * form.pageHeight + (pageCount - 1) * PAGE_GAP_PHONE;
    for (let i = 0; i < pageCount; i++) {
      pageOffsets.push({
        x: 0,
        y: i * (form.pageHeight + PAGE_GAP_PHONE),
      });
    }
  }

  let minScale: number;
  if (isDesktop) {
    const availW = Math.max(320, viewportWidth - 56);
    const availH = Math.max(300, viewportHeight - 230);
    minScale = Math.min(availW / worldWidth, availH / worldHeight);
  } else {
    const availW = Math.max(240, viewportWidth - 20);
    minScale = availW / form.pageWidth;
  }

  const maxScale = isDesktop ? 1.8 : 1.5;

  return {
    isDesktop,
    pageOffsets,
    worldWidth,
    worldHeight,
    minScale,
    maxScale,
  };
}

/**
 * Converts a page-local point into world space.
 */
export function pageToWorld(page: number, point: Point, layout: PageLayout): Point {
  const offset = layout.pageOffsets[page] ?? { x: 0, y: 0 };
  return {
    x: offset.x + point.x,
    y: offset.y + point.y,
  };
}

/**
 * Converts a world point into screen space: translate + point * scale.
 */
export function worldToScreen(worldPoint: Point, camera: CameraTarget): Point {
  return {
    x: camera.translateX + worldPoint.x * camera.scale,
    y: camera.translateY + worldPoint.y * camera.scale,
  };
}

/**
 * Computes the screen-space cursor tip position for a given field.
 */
export function getFieldCursorScreenPoint(
  field: FormField,
  layout: PageLayout,
  camera: CameraTarget
): Point {
  const geom = resolveFieldGeometry(field);
  const worldTip = pageToWorld(geom.page, geom.tip, layout);
  return worldToScreen(worldTip, camera);
}

/**
 * Computes the camera transform (scale + translateX + translateY) for the active frame.
 *
 * Rules from spec:
 * - Active frame sits at ~32% of screen height on phone and ~38% on desktop.
 * - Zoom per step = clamp(0.78 * refWidth / widestFrameInStep, minScale, maxScale).
 * - Phone: min = fit to width, max = 1.5. Desktop: min = fit both pages, max = 1.8.
 * - Read-back: desktop fits both pages in view; phone scrolls freely.
 * - Reduced motion: fixed scale (minScale), no zoom/pan transitions.
 */
export function computeCameraTarget(params: {
  form: FormDefinition;
  layout: PageLayout;
  viewportWidth: number;
  viewportHeight: number;
  activeField: FormField | null;
  stepFields: FormField[];
  isReadbackView: boolean;
  reducedMotion: boolean;
  /** Keep the complete two-page form visible while an embedded walkthrough fills it. */
  fitWholeForm?: boolean;
}): CameraTarget {
  const {
    form,
    layout,
    viewportWidth,
    viewportHeight,
    activeField,
    stepFields,
    isReadbackView,
    reducedMotion,
    fitWholeForm = false,
  } = params;

  const { isDesktop, worldWidth, worldHeight, minScale, maxScale } = layout;

  // The landing stage is a smaller window than /try. Keep its complete A4 spread in view while the
  // scripted conversation fills it; the active field remains highlighted and the cursor still tracks it.
  if (fitWholeForm && isDesktop) {
    const scale = minScale;
    const scaledW = worldWidth * scale;
    const scaledH = worldHeight * scale;
    const topClear = 76;
    const bottomClear = 136;
    const availableH = viewportHeight - topClear - bottomClear;
    return {
      scale,
      translateX: (viewportWidth - scaledW) / 2,
      translateY: topClear + Math.max(0, (availableH - scaledH) / 2),
      scrollable: false,
    };
  }

  // Reduced motion: fixed fit scale, scrollable on phone/overflow, zero animated pan/zoom
  if (reducedMotion) {
    const scale = minScale;
    const scaledW = worldWidth * scale;
    const scaledH = worldHeight * scale;
    const translateX = Math.max(10, (viewportWidth - scaledW) / 2);
    const translateY = isDesktop
      ? Math.max(78, (viewportHeight - 130 - scaledH) / 2 + 24)
      : 78;
    return {
      scale,
      translateX,
      translateY,
      scrollable: !isDesktop || scaledH > viewportHeight - 180,
    };
  }

  // Read-back / confirmed / choosing correction
  if (isReadbackView || !activeField) {
    const scale = minScale;
    const scaledW = worldWidth * scale;
    const scaledH = worldHeight * scale;
    const translateX = (viewportWidth - scaledW) / 2;

    if (isDesktop) {
      // Fit both pages cleanly between top caption and bottom Yes/Change pills
      const topClear = 76;
      const bottomClear = 136;
      const availH = viewportHeight - topClear - bottomClear;
      const translateY = topClear + Math.max(0, (availH - scaledH) / 2);
      return {
        scale,
        translateX,
        translateY,
        scrollable: false,
      };
    }

    // Phone read-back: scrollable full-width stack
    return {
      scale,
      translateX: Math.max(10, translateX),
      translateY: 78,
      scrollable: true,
    };
  }

  // Active field following!
  // Compute widest frame in step (for tick groups, include label width so zoom stays balanced)
  const fieldsToMeasure = stepFields.length > 0 ? stepFields : [activeField];
  const widestFrameInStep = fieldsToMeasure.reduce((maxW, f) => {
    const effectiveW = f.type === 'tick' ? Math.max(f.w + 130, 175) : Math.max(f.w, 160);
    return Math.max(maxW, effectiveW);
  }, 180);

  const refWidth = isDesktop ? Math.min(viewportWidth, 960) : viewportWidth;
  const rawZoom = (0.78 * refWidth) / widestFrameInStep;
  const scale = clamp(rawZoom, minScale, maxScale);

  const geom = resolveFieldGeometry(activeField);
  const frameCenterWorld = pageToWorld(
    geom.page,
    {
      x: geom.rect.x + (activeField.type === 'tick' ? 70 : geom.rect.w / 2),
      y: geom.rect.y + geom.rect.h / 2,
    },
    layout
  );

  const targetYRatio = isDesktop ? 0.38 : 0.32;
  const targetScreenX = viewportWidth / 2;
  const targetScreenY = viewportHeight * targetYRatio;

  let translateX = targetScreenX - frameCenterWorld.x * scale;
  const translateY = targetScreenY - frameCenterWorld.y * scale;

  // Keep page horizontally bounded within comfortable desk margin
  const scaledPageW = form.pageWidth * scale;
  const scaledWorldW = worldWidth * scale;
  if (scaledWorldW <= viewportWidth - 32) {
    translateX = (viewportWidth - scaledWorldW) / 2;
  } else {
    const minTx = viewportWidth - scaledWorldW - 24;
    const maxTx = 24;
    // Also ensure active page stays nicely in view
    const pageOffset = layout.pageOffsets[geom.page]?.x ?? 0;
    const minPageTx = viewportWidth - (pageOffset * scale + scaledPageW) - 16;
    const maxPageTx = 16 - pageOffset * scale;
    const bounded = clamp(translateX, Math.min(minTx, minPageTx), Math.max(maxTx, maxPageTx));
    translateX = bounded;
  }

  return {
    scale,
    translateX,
    translateY,
    scrollable: false,
  };
}
