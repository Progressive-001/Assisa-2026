import { describe, expect, it } from 'vitest'
import { BANK_FORM_DEFINITION } from '../../data/bankForm'
import { computeCameraTarget, computePageLayout } from '../camera'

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
