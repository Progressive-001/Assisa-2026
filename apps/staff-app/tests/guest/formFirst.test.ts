// The handover from the kiosk to the form-first screen: "Try the demo" picks the form (its own
// welcome, its tiles, its upload box), and ANY form picked there — the bank's drawn example, the
// second example, a published form, or the visitor's own upload — is then shown on that screen: at
// its own size, with its camera, its cursor and its nine steps, instead of beside a conversation.
import { describe, expect, it } from 'vitest'
import { FORM_FIRST_FORM, FORM_FIRST_URL, formFirstHref, formFirstSelectionHref } from '../../src/features/guest/formFirst'

describe('the form-first handover', () => {
  it('names the screen for the form the visitor chose, whichever form it is', () => {
    expect(formFirstHref('meridian-personal-ao-01', '/form-first/')).toBe(
      '/form-first/try?form=meridian-personal-ao-01'
    )
    expect(formFirstHref('sample-account-opening-v1', '/form-first/')).toBe(
      '/form-first/try?form=sample-account-opening-v1'
    )
    // A visitor's own upload is handed over like any other form, by the id it was read under.
    expect(formFirstHref('own-8f2c1a', '/form-first/')).toBe('/form-first/try?form=own-8f2c1a')
  })

  it("is a path on the kiosk's own address, never the visitor's localhost", () => {
    // vite-plugin-form-first.ts mounts the form-first app at /form-first, so the handover stays on the
    // origin the visitor is already on — the one address a preview of this repository has.
    expect(FORM_FIRST_URL).toBe('/form-first/')
    expect(formFirstHref('sample-account-opening-v1')).toBe('/form-first/try?form=sample-account-opening-v1')
  })

  it('hands every kiosk selection to the form-first screen', () => {
    // The money-problem/complaint tile has no form-first form id, so it and situation choices use the
    // newly created default A4 form. Actual form tiles keep and load their own form id.
    expect(formFirstSelectionHref('txn-complaint', '/form-first/')).toBe('/form-first/try?form=bank')
    expect(formFirstSelectionHref(undefined, '/form-first/')).toBe('/form-first/try?form=bank')
    expect(formFirstSelectionHref('published-form-123', '/form-first/')).toBe(
      '/form-first/try?form=published-form-123'
    )
    expect(formFirstSelectionHref('sample-account-opening-v1', '/form-first/')).toBe(
      '/form-first/try?form=sample-account-opening-v1'
    )
  })

  it('draws the bank form when no other is named', () => {
    expect(FORM_FIRST_FORM).toBe('bank')
  })

  it('escapes an id rather than trusts it', () => {
    expect(formFirstHref('a b&c', '/x/')).toBe('/x/try?form=a%20b%26c')
  })
})
