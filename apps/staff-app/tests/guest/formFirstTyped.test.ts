// @vitest-environment jsdom
// The complaint, end to end on the form screen: the real screen (apps/form-first TryPage) with the
// kiosk's own handover and reader, in normal motion, with a clock that moves in small steps so that
// the screen's own effects run (the cursor's move, the writing, the held-answer drain). A visitor types
// each answer without touching the mouse, waits, and every box must hold exactly what was typed - never
// one of the chosen situation's made-up details. No network, no voice, nothing spent.
import { createElement, StrictMode, type ComponentType } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TryPage as Screen, type TryPageProps } from '../../../form-first/src/pages/TryPage'
import { COMPLAINT_FORM } from '../../src/data/complaintForm'
import { WORKFLOW } from '../../src/data/workflow'
import { complaintHandover } from '../../src/features/guest/complaintHandover'
import { checkFormFirstAnswer } from '../../src/features/guest/formFirstGuard'
import { understandFor } from '../../src/features/guest/formFirstUnderstand'
import { SCENARIOS } from '../../src/features/guest/scenarios'

// Many small clock steps run here, and the whole suite runs beside other files: allow for a slow machine.
vi.setConfig({ testTimeout: 90_000 })

// React 19 only batches in `act` when told it is in a test.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TryPage = Screen as ComponentType<TryPageProps>
const atm = SCENARIOS.find((s) => s.id === 'atm')!

beforeEach(() => {
  // Wednesday 2 December 2026.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
  vi.setSystemTime(new Date('2026-12-02T09:00:00'))
  // Testing Library looks for Jest's fake clock to drain its own waits; Vitest's has the same shape.
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/tts') return { ok: false, status: 503, body: null, headers: new Headers() }
      return { ok: true, status: 200, json: async () => ({ mock: true, ai: null }) }
    }),
  )
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** A browser drops focus from a control that becomes disabled (jsdom does not): the same here. */
const dropFocusFromDisabled = () => {
  const active = document.activeElement
  if (active instanceof HTMLInputElement && active.disabled) {
    // jsdom will not blur a disabled control, so it is made focusable for the moment it is blurred.
    active.disabled = false
    active.blur()
    active.disabled = true
  }
}

/** Time passes in small steps, each one let into React, so that the effects the screen sets up run as
 *  they do in a browser. `each` looks at the page between the steps. */
const wait = async (ms: number, each?: () => void) => {
  for (let spent = 0; spent < ms; spent += 50) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50)
    })
    dropFocusFromDisabled()
    each?.()
  }
}

/** What a box on the page shows: its ink. */
const box = (id: string) => document.querySelector(`[data-field-id="${id}"]`)?.textContent ?? ''
const ticked = (id: string) => Boolean(document.querySelector(`[data-field-id="${id}"] svg`))
const caption = () => screen.getByTestId('assisa-caption').textContent ?? ''
const typingBox = () => screen.getByLabelText('Type your answer') as HTMLInputElement

const open = () =>
  render(
    createElement(
      StrictMode,
      null,
      createElement(TryPage, {
        formId: WORKFLOW.id,
        initialForm: complaintHandover(atm),
        initialLanguage: 'en',
        guard: checkFormFirstAnswer,
        understand: understandFor(COMPLAINT_FORM),
      }),
    ),
  )

describe('the complaint form, typed answer by answer', () => {
  it('holds what was typed, never the situation’s made-up details, and the typing box keeps focus', async () => {
    const typist = userEvent.setup({ delay: null })
    open()
    await wait(100)
    // The one click: into the typing box. Every answer after that is typed, with no more clicks.
    await typist.click(typingBox())

    const answer = async (said: string) => {
      expect(document.activeElement, `focus before "${said}"`).toBe(typingBox())
      await typist.keyboard(said)
      await typist.keyboard('{Enter}')
      // While Assisa reads it and writes it, the box stays the focused one and is never disabled.
      await wait(7000, () => {
        expect(typingBox().disabled).toBe(false)
        expect(document.activeElement).toBe(typingBox())
      })
    }

    await answer('my name na musa bello')
    await answer('0123456789')
    await answer('08034128891')
    await answer('no')
    await answer('12 Allen Avenue, Ikeja')
    await answer('the atm no give me money but e debit me')
    await answer('na 28 november')
    // A guess about the year is checked with the customer: nothing is written until they say yes.
    expect(caption()).toContain('I heard 28/11/2026. Is that right?')
    expect(box('txnDate')).toBe('')
    await answer('yes')
    await answer('i lose 20k')

    expect(box('customerName')).toBe('MUSA BELLO')
    expect(box('accountNumber')).toBe('0123456789')
    expect(box('phone')).toBe('08034128891')
    expect(box('email')).toBe('')
    expect(box('address')).toBe('12 Allen Avenue, Ikeja')
    expect(ticked('complaintType:ATM debited, no cash')).toBe(true)
    // 28 November, the most recent one that has passed (today is 2 December 2026).
    expect(box('txnDate')).toBe('28112026')
    expect(box('amount')).toBe('20000')
    // None of the situation’s own made-up details is on the form.
    for (const made of ['3019283746', '07062229090', 'musa.bello@example.com', 'Kaduna', '02122026']) {
      expect(document.body.textContent).not.toContain(made)
    }
  })

  it('writes the situation’s made-up detail only when the visitor taps it', async () => {
    const typist = userEvent.setup({ delay: null })
    open()
    await wait(100)
    await typist.click(typingBox())
    await typist.keyboard('musa bello')
    await typist.keyboard('{Enter}')
    await wait(7000)
    expect(box('accountNumber')).toBe('')
    // The offered answer is one tap away; until it is tapped nothing of it is written.
    const offered = screen.getByTestId('suggested-answer')
    expect(offered.textContent).toBe('Try:3019283746')
    await typist.click(offered)
    await wait(7000)
    expect(box('accountNumber')).toBe('3019283746')
  })
})
