// What the form-first screen is given by the kiosk: the check for a secret, the visitor's language,
// and the form's questions from the top. A PIN, an OTP, a password or a card code is never written on
// the form, sent anywhere or kept.
import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { hasSecret } from '../../src/features/assistant/understand'
import { formFirstChoice } from '../../src/features/guest/formFirst'
import { checkFormFirstAnswer } from '../../src/features/guest/formFirstGuard'
import { linesFor } from '../../src/features/language/lines'
import { TryPage, type TryPageProps } from '../../../form-first/src/pages/TryPage'
import { createInitialChoreographyState, submitGuardedInput } from '../../../form-first/src/lib/choreography'
import { BANK_FORM_DEFINITION } from '../../../form-first/src/data/bankForm'

const Screen = TryPage as ComponentType<TryPageProps>

describe('a secret in an answer', () => {
  it.each(['my pin na 4821', 'my card pin is 4821', 'otp is 554433', 'password: abc123', 'the cvv is 123'])('is refused: "%s"', (said) => {
    expect(hasSecret(said)).toBe(true)
  })

  it('is not mistaken for an amount, a date or a phone number', () => {
    for (const said of ['I lost 5000 naira', '14 March 1991', '0803 412 8891', 'I entered my PIN and 5000 was deducted']) {
      expect(hasSecret(said)).toBe(false)
    }
  })

  it('is refused in English with the English line, and in Pidgin with the Pidgin one', () => {
    expect(checkFormFirstAnswer('my pin na 4821', 'en')).toEqual({ refused: true, line: linesFor('en').secretNeverNeeded })
    expect(checkFormFirstAnswer('my pin na 4821', 'pcm')).toEqual({ refused: true, line: linesFor('pcm').secretNeverNeeded })
    expect(checkFormFirstAnswer('otp is 554433', 'pcm').refused).toBe(true)
    expect(checkFormFirstAnswer('password: abc123', 'en').refused).toBe(true)
  })

  it('does not refuse an amount', () => {
    expect(checkFormFirstAnswer('I lost 5000 naira', 'en')).toEqual({ refused: false })
    expect(checkFormFirstAnswer('I lost 5000 naira', 'pcm')).toEqual({ refused: false })
  })

  it('writes nothing on the form when the kiosk check refuses', () => {
    const state = createInitialChoreographyState(BANK_FORM_DEFINITION)
    const result = submitGuardedInput(state, BANK_FORM_DEFINITION, 'my pin na 4821', 'pcm', checkFormFirstAnswer)
    expect(result.state).toBe(state)
    expect(result.state.values).toEqual({})
    expect(result.refusal).toBe(linesFor('pcm').secretNeverNeeded)
  })
})

describe('the visitor\'s language goes with the form', () => {
  it('is kept when the kiosk hands the form over', () => {
    expect(formFirstChoice('sample-account-opening-v1', undefined, 'pcm')).toMatchObject({ formId: 'sample-account-opening-v1', language: 'pcm' })
    expect(formFirstChoice('sample-account-opening-v1', undefined, 'en').language).toBe('en')
    expect(formFirstChoice(undefined, undefined, 'pcm')).toMatchObject({ formId: 'bank', language: 'pcm' })
    expect(formFirstChoice('txn-complaint', undefined, 'pcm')).toMatchObject({ formId: 'bank', language: 'pcm' })
    // No language given: English, as before.
    expect(formFirstChoice('bank').language).toBe('en')
  })

  it('shows the screen in Pidgin when it is given Pidgin, and in English otherwise', () => {
    const pidgin = renderToStaticMarkup(createElement(Screen, { formId: 'bank', initialLanguage: 'pcm', silent: true }))
    expect(pidgin).toContain('Which account you wan open today?')
    const english = renderToStaticMarkup(createElement(Screen, { formId: 'bank', initialLanguage: 'en', silent: true }))
    expect(english).toContain('Which account would you like to open today?')
  })
})
