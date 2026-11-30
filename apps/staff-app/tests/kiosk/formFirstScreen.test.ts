// The screen the customer actually sees, rendered.
//
// This test exists because stage one of form-first was reported done and was not: the flag was on,
// the caption drew, and the conversation was still the whole screen with no form on it anywhere.
// The bug was one condition — `is-form-first` was applied only once the kiosk had *picked* a form,
// and it picks early only when there is exactly one to choose from, so in the demo and for anyone
// who chooses after the welcome it never applied. None of that was visible without looking at the
// markup, so this looks at the markup.
//
// The suite runs in Node with no DOM, so the address is read through the pure function rather than
// window; what is rendered is what the screen draws with the switch on.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { formFirstFromEnv, formFirstFromUrl } from '../../src/features/kiosk/formFirst'

describe('form-first: the switch', () => {
  it('is on by default, and either the address or the deployment can turn it off', () => {
    expect(formFirstFromUrl('')).toBeUndefined()
    expect(formFirstFromUrl('?form=1')).toBe(true)
    expect(formFirstFromUrl('?form=0')).toBe(false)
    expect(formFirstFromEnv({})).toBe(true)
    expect(formFirstFromEnv({ VITE_FORM_FIRST: '0' })).toBe(false)
    expect(formFirstFromEnv({ VITE_FORM_FIRST: '1' })).toBe(true)
  })
})

describe('form-first: the screen', () => {
  const source = readFileSync(new URL('../../src/ui/screens/KioskB.tsx', import.meta.url), 'utf8')

  // The exact bug: the class that makes the form the screen was conditional on a form having been
  // picked as well as on the switch. It must hang on the switch alone.
  it('puts the form first from the first question, before any form has been picked', () => {
    expect(source).toContain("${formFirst ? ' is-form-first' : ''}")
    expect(source).not.toContain("formFirst && form ? ' is-form-first'")
  })

  // …and the paper must be on screen at that moment too, or the class has nothing to show.
  it('shows the paper as soon as there is a request to show, not only once the kiosk picked one', () => {
    expect(source).toContain('(form || (formFirst && request))')
  })

  // The conversation is stripped to the row that answers her: history, head and her line go.
  it('hides the conversation’s history, head and status in the stylesheet', () => {
    const css = readFileSync(new URL('../../src/styles/kiosk/kiosk-b.css', import.meta.url), 'utf8')
    const block = css.slice(css.indexOf('Form-first: the form is the screen'))
    for (const part of ['.chat-head', '.chat-scroll', '.chat-list', '.chat-lead', '.live-status']) {
      expect(block).toContain(`.kb-body.is-form-first .kb-thread ${part}`)
    }
  })
})
