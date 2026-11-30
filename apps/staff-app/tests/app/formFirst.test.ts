// The form-first switch (src/features/kiosk/formFirst.ts): off unless asked for, and the address can
// ask for it on any deployment without a deploy.
import { describe, expect, it } from 'vitest'
import { formFirstFromEnv, formFirstFromUrl, formFirstNow } from '../../src/features/kiosk/formFirst'

describe('the form-first switch', () => {
  it('is off when nothing asks for it', () => {
    expect(formFirstFromEnv({})).toBe(false)
    expect(formFirstFromEnv({ VITE_FORM_FIRST: '' })).toBe(false)
    expect(formFirstNow('', {})).toBe(false)
  })

  it('is on for 1, on, yes and true, whatever the case; off for anything else', () => {
    for (const on of ['1', 'on', 'YES', 'true', ' True ']) expect(formFirstFromEnv({ VITE_FORM_FIRST: on })).toBe(true)
    for (const off of ['0', 'off', 'no', 'false', 'maybe']) expect(formFirstFromEnv({ VITE_FORM_FIRST: off })).toBe(false)
  })

  it('an address can ask for it, or refuse it, without a deploy', () => {
    expect(formFirstFromUrl('?form=1')).toBe(true)
    expect(formFirstFromUrl('?form=0')).toBe(false)
    expect(formFirstFromUrl('?other=1')).toBeUndefined()
    expect(formFirstFromUrl('')).toBeUndefined()
  })

  it('the address wins over the deployment, because it is the more specific instruction', () => {
    expect(formFirstNow('?form=1', {})).toBe(true)
    expect(formFirstNow('?form=0', { VITE_FORM_FIRST: '1' })).toBe(false)
    // No choice in the address: the deployment decides.
    expect(formFirstNow('?ref=email', { VITE_FORM_FIRST: '1' })).toBe(true)
    expect(formFirstNow('', { VITE_FORM_FIRST: '1' })).toBe(true)
  })
})
