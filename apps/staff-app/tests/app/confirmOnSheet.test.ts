// The read-back-on-the-sheet switch (src/features/kiosk/confirmOnSheet.ts).
import { describe, expect, it } from 'vitest'
import { confirmOnSheetFromEnv, confirmOnSheetFromUrl, confirmOnSheetNow } from '../../src/features/kiosk/confirmOnSheet'

describe('confirming on the sheet', () => {
  it('is on unless a deployment turns it off, since form-first hides the card it replaces', () => {
    expect(confirmOnSheetFromEnv({})).toBe(true)
    expect(confirmOnSheetFromEnv({ VITE_FORM_FIRST_CONFIRM: '' })).toBe(true)
    expect(confirmOnSheetFromEnv({ VITE_FORM_FIRST_CONFIRM: '0' })).toBe(false)
    expect(confirmOnSheetFromEnv({ VITE_FORM_FIRST_CONFIRM: 'off' })).toBe(false)
  })

  it('can be refused from the address, without a deploy', () => {
    expect(confirmOnSheetFromUrl('?confirm=0')).toBe(false)
    expect(confirmOnSheetFromUrl('?confirm=1')).toBe(true)
    expect(confirmOnSheetFromUrl('?form=1')).toBeUndefined()
  })

  it('the address wins over the deployment', () => {
    expect(confirmOnSheetNow('?confirm=0', {})).toBe(false)
    expect(confirmOnSheetNow('', { VITE_FORM_FIRST_CONFIRM: '0' })).toBe(false)
  })
})
