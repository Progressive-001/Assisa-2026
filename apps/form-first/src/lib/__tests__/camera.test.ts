import { describe, expect, it } from 'vitest'
import { BANK_FORM_DEFINITION } from '../../data/bankForm'
import { REVIEW_MAX_WIDTH, computeCameraTarget, computePageLayout, computeReviewLayout, pageToWorld } from '../camera'

describe('the embedded form-first camera', () => {
  it('can keep the complete A4 spread visible during the landing walkthrough', () => {
    const viewportWidth = 1050
    const viewportHeight = 768
    const layout = computePageLayout(BANK_FORM_DEFINITION, viewportWidth, viewportHeight)
    const activeField = BANK_FORM_DEFINITION.fields.find((field) => field.id === 'dob') ?? null
    const params = {
      form: BANK_FORM_DEFINITION,
      layout,
      viewportWidth,
      viewportHeight,
      activeField,
      stepFields: activeField ? [activeField] : [],
      isReadbackView: false,
      reducedMotion: false,
    }

    const fitted = computeCameraTarget({ ...params, fitWholeForm: true })
    const focused = computeCameraTarget(params)

    expect(fitted.scale).toBe(layout.minScale)
    expect(fitted.scale).toBeLessThan(focused.scale)
    expect(fitted.scrollable).toBe(false)
    expect(fitted.translateX).toBe((viewportWidth - layout.worldWidth * fitted.scale) / 2)
  })
})

describe('reading the form back at "Is this correct?"', () => {
  const form = BANK_FORM_DEFINITION

  it('draws one page at a readable size: its width fits the screen, up to about 900 px on a laptop', () => {
    for (const width of [1024, 1280, 1920]) {
      const layout = computeReviewLayout(form, width, 0)
      const drawn = layout.worldWidth * layout.minScale
      expect(drawn).toBeLessThanOrEqual(REVIEW_MAX_WIDTH)
      expect(drawn).toBeLessThanOrEqual(width - 28)
      expect(drawn).toBeGreaterThan(Math.min(REVIEW_MAX_WIDTH, width - 56) - 1)
      // Far larger than the whole-form view, which was too small to read.
      expect(layout.minScale).toBeGreaterThan(computePageLayout(form, width, 800).minScale)
      expect(layout.worldWidth).toBe(form.pageWidth)
      expect(layout.worldHeight).toBe(form.pageHeight)
    }
  })

  it('is the full width of the screen on a phone', () => {
    const layout = computeReviewLayout(form, 390, 1)
    expect(layout.isDesktop).toBe(false)
    expect(layout.worldWidth * layout.minScale).toBe(390 - 16)
  })

  it('keeps every page at the origin (only one is drawn) and never reads a page that is not there', () => {
    const layout = computeReviewLayout(form, 1280, 1)
    expect(layout.pageOffsets).toHaveLength(form.pageCount)
    expect(layout.pageOffsets.every((offset) => offset.x === 0 && offset.y === 0)).toBe(true)
    expect(computeReviewLayout(form, 1280, 99).pageOffsets).toHaveLength(form.pageCount)
    expect(computeReviewLayout(form, 1280, -3).worldWidth).toBe(form.pageWidth)
  })

  it('scrolls at that size, never animated, even with reduced motion', () => {
    const layout = computeReviewLayout(form, 1280, 0)
    for (const reducedMotion of [false, true]) {
      const camera = computeCameraTarget({
        form,
        layout,
        viewportWidth: 1280,
        viewportHeight: 800,
        activeField: null,
        stepFields: [],
        isReadbackView: true,
        reducedMotion,
        readablePage: true,
      })
      expect(camera.scrollable).toBe(true)
      expect(camera.scale).toBe(layout.minScale)
    }
  })

  it('the whole-form view still fits both pages, with room under the caption for the page controls', () => {
    const layout = computePageLayout(form, 1280, 800)
    const base = { form, layout, viewportWidth: 1280, viewportHeight: 800, activeField: null, stepFields: [], isReadbackView: true, reducedMotion: false }
    const plain = computeCameraTarget(base)
    const withBar = computeCameraTarget({ ...base, reviewBar: true })
    expect(plain.scale).toBe(layout.minScale)
    expect(plain.scrollable).toBe(false)
    expect(withBar.translateY).toBeGreaterThanOrEqual(116)
    expect(withBar.scale).toBeLessThanOrEqual(layout.minScale)
    expect(withBar.translateY + layout.worldHeight * withBar.scale).toBeLessThanOrEqual(800 - 136 + 1)
  })

  it('the landing film keeps the whole form, with or without a reading page asked for elsewhere', () => {
    const layout = computePageLayout(form, 1050, 768)
    const camera = computeCameraTarget({
      form, layout, viewportWidth: 1050, viewportHeight: 768, activeField: null, stepFields: [], isReadbackView: true, reducedMotion: false, fitWholeForm: true,
    })
    expect(camera.scale).toBe(layout.minScale)
    expect(camera.scrollable).toBe(false)
  })
})

describe('the camera follows onto a page and keeps the whole page in view on a laptop', () => {
  const form = BANK_FORM_DEFINITION
  it.each([1024, 1100, 1280, 1366, 1440, 1920])('at %i px wide, every box has its page fully on screen', (viewportWidth) => {
    const viewportHeight = 800
    const layout = computePageLayout(form, viewportWidth, viewportHeight)
    for (const field of form.fields) {
      const camera = computeCameraTarget({
        form, layout, viewportWidth, viewportHeight, activeField: field, stepFields: [field], isReadbackView: false, reducedMotion: false,
      })
      const left = pageToWorld(field.page, { x: 0, y: 0 }, layout).x * camera.scale + camera.translateX
      const right = left + form.pageWidth * camera.scale
      expect(left, `${field.id} left`).toBeGreaterThanOrEqual(-0.5)
      expect(right, `${field.id} right`).toBeLessThanOrEqual(viewportWidth + 0.5)
    }
  })
})

describe('the landing film (embedded) keeps the framing it had before the page-bounded follow', () => {
  // These numbers were taken from the camera as it was before C2 (the follow with no page bound).
  const pinned: Array<{ w: number; h: number; id: string; scale: number; translateX: number; translateY: number }> = [
    { w: 1050, h: 768, id: 'dob', scale: 1.8, translateX: -253.5, translateY: -271.56 },
    { w: 1050, h: 768, id: 'acct_student', scale: 1.8, translateX: -378.6, translateY: 45.24 },
    { w: 1050, h: 768, id: 'address', scale: 1.4208728652751423, translateX: 24, translateY: -603.3099051233396 },
    { w: 1280, h: 800, id: 'dob', scale: 1.8, translateX: -138.5, translateY: -259.4 },
    { w: 390, h: 844, id: 'dob', scale: 1.1836575875486381, translateX: -316.931906614786, translateY: -100.40482490272376 },
    { w: 1920, h: 1080, id: 'address', scale: 1.4208728652751423, translateX: 97.53017077798859, translateY: -484.74990512333966 },
  ];

  it.each(pinned)('$w x $h, $id: exactly the pre-C2 camera', ({ w, h, id, scale, translateX, translateY }) => {
    const form = BANK_FORM_DEFINITION;
    const activeField = form.fields.find((f) => f.id === id) ?? null;
    const camera = computeCameraTarget({
      form,
      layout: computePageLayout(form, w, h),
      viewportWidth: w,
      viewportHeight: h,
      activeField,
      stepFields: activeField ? [activeField] : [],
      isReadbackView: false,
      reducedMotion: false,
      embedded: true,
    });
    expect(camera.scale).toBeCloseTo(scale, 9);
    expect(camera.translateX).toBeCloseTo(translateX, 6);
    expect(camera.translateY).toBeCloseTo(translateY, 6);
    expect(camera.scrollable).toBe(false);
  });

  it('the full-screen form uses the page-bounded follow instead (it keeps the whole page in view)', () => {
    const form = BANK_FORM_DEFINITION;
    const activeField = form.fields.find((f) => f.id === 'dob') ?? null;
    const layout = computePageLayout(form, 1050, 768);
    const params = { form, layout, viewportWidth: 1050, viewportHeight: 768, activeField, stepFields: activeField ? [activeField] : [], isReadbackView: false, reducedMotion: false };
    expect(computeCameraTarget(params)).not.toEqual(computeCameraTarget({ ...params, embedded: true }));
  });
});
