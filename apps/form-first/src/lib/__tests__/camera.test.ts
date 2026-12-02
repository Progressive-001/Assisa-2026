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
