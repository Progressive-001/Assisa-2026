// The handover from the kiosk to the form-first screen: "Try the demo" picks the form (its own
// welcome, its tiles, its upload box), and ANY form picked there — the bank's drawn example, the
// second example, a published form, or the visitor's own upload — is then shown on that screen: at
// its own size, with its camera, its cursor and its nine steps, instead of beside a conversation.
import { describe, expect, it } from 'vitest'
import { FORM_FIRST_FORM, FORM_FIRST_HANDOFF_PREFIX, FORM_FIRST_URL, formFirstHandoffKey, formFirstHref, formFirstSelectionHref, saveFormFirstHandoff } from '../../src/features/guest/formFirst'
import { SAMPLE_FORM } from '../../src/data/sampleForm'

describe('the form-first handover', () => {
  it('stores the just-read upload and its real page in this tab before navigation', () => {
    const values = new Map<string, string>()
    const storage = {
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => { values.delete(key) },
    }
    const id = 'demo-form-abc123'
    const form = { ...SAMPLE_FORM, id, name: 'My uploaded application' }
    expect(saveFormFirstHandoff(form, [{ type: 'image/jpeg', data: 'ZnVsbA==', preview: 'data:image/jpeg;base64,dGh1bWI=' }], storage)).toBe(true)
    expect(formFirstHandoffKey(id)).toBe(`${FORM_FIRST_HANDOFF_PREFIX}${id}`)
    const handoff = JSON.parse(values.get(formFirstHandoffKey(id))!)
    expect(handoff.id).toBe(id)
    expect(handoff.title).toBe('My uploaded application')
    expect(handoff.drawings[0].url).toBe('data:image/jpeg;base64,ZnVsbA==')
    // The name is asked first, in the parts the form prints it in; then the form's own order goes on.
    expect(handoff.steps[0].promptEn).toBe('What is your surname?')
    expect(handoff.steps[3].promptEn).toBe(form.fields.find((field) => field.route !== 'staff-only' && field.key !== 'customerName')?.question)
  })

  it('falls back to the prepared page preview if full images exceed tab storage', () => {
    const values = new Map<string, string>()
    const storage = {
      setItem: (key: string, value: string) => {
        if (value.includes('data:image/jpeg;base64,full')) throw new Error('quota')
        values.set(key, value)
      },
      removeItem: (key: string) => { values.delete(key) },
    }
    const id = 'demo-form-preview'
    expect(saveFormFirstHandoff(
      { ...SAMPLE_FORM, id },
      [{ type: 'image/jpeg', data: 'full', preview: 'data:image/jpeg;base64,thumb' }],
      storage,
    )).toBe(true)
    const handoff = JSON.parse(values.get(formFirstHandoffKey(id))!)
    expect(handoff.drawings[0].url).toBe('data:image/jpeg;base64,thumb')
  })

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
