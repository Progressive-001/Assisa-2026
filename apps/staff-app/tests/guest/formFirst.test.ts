// The handover from the kiosk to the form-first screen: "Try the demo" picks the form (its own
// welcome, its tiles, its upload box), and the form the form-first app draws is then shown there — at
// its own size, with its camera, its cursor and its nine steps — instead of beside a conversation.
//
// Only that form hands over. Another form the bank published, or a visitor's own upload, keeps the
// kiosk's fill: the form-first app draws one form, and cannot read anything but a PDF.
import { describe, expect, it } from 'vitest'
import { FORM_FIRST_FORM, FORM_FIRST_URL, drawnByFormFirst, formFirstHref } from '../../src/features/guest/formFirst'

describe('the form-first handover', () => {
  it('knows the form it draws, and no other', () => {
    expect(drawnByFormFirst(FORM_FIRST_FORM)).toBe(true)
    expect(drawnByFormFirst('sample-account-opening-v1')).toBe(false)
    expect(drawnByFormFirst('a-form-a-bank-published')).toBe(false)
  })
  it('names the address of that screen, with the form it starts on', () => {
    expect(formFirstHref('http://localhost:5176/')).toBe('http://localhost:5176/try?form=bank')
    expect(formFirstHref('https://forms.example.com')).toBe('https://forms.example.com/try?form=bank')
    expect(formFirstHref('/form-first/')).toBe('/form-first/try?form=bank')
  })
  it("is a path on the kiosk's own address, never the visitor's localhost", () => {
    // vite-plugin-form-first.ts mounts the form-first app at /form-first, so the handover stays on the
    // origin the visitor is already on — the one address a preview of this repository has.
    expect(FORM_FIRST_URL).toBe('/form-first/')
    expect(formFirstHref()).toBe('/form-first/try?form=bank')
  })
  it('the form it draws is the Meridian Trust account-opening form', () => {
    expect(FORM_FIRST_FORM).toBe('meridian-personal-ao-01')
  })
})
