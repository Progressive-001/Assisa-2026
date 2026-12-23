// @vitest-environment jsdom
// One demo is one form started, counted at the customer's FIRST answer written to the form (the form
// screen's `onFormStarted`), not when the form is handed over. Opening a form, a form that failed to
// load, or leaving before any answer spends nothing; finishing costs nothing more. A visitor is never
// cut off in the middle of a form: when nothing is left, the welcome says so before the next one opens.
// The form screen itself is a stand-in here, with buttons to answer, confirm and leave. No network.
import { createElement, type ComponentProps } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StoreProvider } from '../../src/app/store/StoreProvider'
import { setGuest, setGuestDemo } from '../../src/features/guest/guest'
import { demosLeft, forgetSpent, noteDemoStarted, spentDemos } from '../../src/features/guest/spent'
import { linesFor } from '../../src/features/language/lines'
import { formFirstFacts } from '../../src/features/guest/formFirstEnd'
import KioskDemo from '../../src/ui/screens/KioskDemo'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// The form screen: a stand-in that can say yes (with a result) or leave.
vi.mock('../../../form-first/src/pages/TryPage', async () => {
  const { createElement: h } = await import('react')
  return {
    TryPage: (props: { onConfirmed?: (r: unknown) => void; onExit?: () => void; onFormStarted?: () => void; onNewForm?: () => void; canFillAnother?: boolean }) =>
      h('div', { 'data-testid': 'form-screen', 'data-can-fill-another': String(props.canFillAnother) }, [
        h('button', { key: 'first', onClick: () => props.onFormStarted?.() }, 'write the first answer'),
        h('button', { key: 'again', onClick: () => props.onNewForm?.() }, 'new form'),
        h('button', { key: 'yes', onClick: () => props.onConfirmed?.({ formId: 'txn-complaint', values: { customerName: 'Amina Bello' }, answers: 4, correctedFieldIds: [], confirmedAt: '2026-12-02T09:30:00.000Z' }) }, 'say yes'),
        h('button', { key: 'drawn', onClick: () => props.onConfirmed?.({ formId: 'bank', values: { surname: 'Bello' }, answers: 2, correctedFieldIds: [], confirmedAt: '2026-12-02T09:30:00.000Z' }) }, 'say yes to the drawn form'),
        h('button', { key: 'out', onClick: () => props.onExit?.() }, 'leave the form'),
      ]),
  }
})

// The facts that go with the feedback are made by this function: it is watched, and does its own work.
vi.mock('../../src/features/guest/formFirstEnd', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/features/guest/formFirstEnd')>()
  return { ...actual, formFirstFacts: vi.fn(actual.formFirstFacts) }
})

const T = linesFor('en')

beforeEach(() => {
  forgetSpent()
  Element.prototype.scrollTo = (() => undefined) as typeof Element.prototype.scrollTo
  window.scrollTo = (() => undefined) as typeof window.scrollTo
  window.print = () => undefined
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ forms: [], mock: true }), headers: new Headers() })))
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, onchange: null, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(() => {
  cleanup()
  forgetSpent()
  setGuest(false)
  setGuestDemo('')
  vi.unstubAllGlobals()
})

const open = () => render(createElement(StoreProvider, { guest: true, kiosk: true } as ComponentProps<typeof StoreProvider>, createElement(KioskDemo)))
const click = async (el: HTMLElement) => {
  await act(async () => {
    fireEvent.click(el)
  })
}
const pill = (container: HTMLElement) => container.querySelector('.kd-pill')?.textContent ?? ''
/** From the welcome to the form screen: the money-problem pill, then the first made-up situation. */
const startAForm = async () => {
  await click(await screen.findByRole('button', { name: T.demoMoneyTitle }))
  const situations = await screen.findByLabelText(T.demoPick)
  await click(situations.querySelectorAll('button')[0] as HTMLElement)
  return screen.findByTestId('form-screen')
}

describe('one demo is one form started', () => {
  it('opening a form spends nothing: the first answer written does, once', async () => {
    const { container } = open()
    expect(pill(container)).toContain('2 of 2 demos left')
    await startAForm()
    expect(spentDemos().demos).toBe(0)
    await click(screen.getByRole('button', { name: 'write the first answer' }))
    expect(spentDemos().demos).toBe(1)
    expect(demosLeft(spentDemos())).toBe(1)
    // Leaving the form: back at the welcome, with one left, and nothing more spent.
    await click(screen.getByRole('button', { name: 'leave the form' }))
    expect(spentDemos().demos).toBe(1)
    expect(pill(container)).toContain('1 of 2 demos left')
  })

  it('leaving a form before any answer (or one that failed to open) spends nothing', async () => {
    const { container } = open()
    await startAForm()
    await click(screen.getByRole('button', { name: 'leave the form' }))
    expect(spentDemos().demos).toBe(0)
    expect(pill(container)).toContain('2 of 2 demos left')
  })

  it('finishing a form (a yes, then Done) spends nothing more', async () => {
    open()
    await startAForm()
    await click(screen.getByRole('button', { name: 'write the first answer' }))
    expect(spentDemos().demos).toBe(1)
    await click(screen.getByRole('button', { name: 'say yes' }))
    // The ending: Demo complete, with Done.
    expect(await screen.findByText('Demo complete')).toBeTruthy()
    expect(spentDemos().demos).toBe(1)
    await click(screen.getByRole('button', { name: T.kioskDone }))
    expect(spentDemos().demos).toBe(1)
  })

  it('the second form spends the second at its first answer, and the visitor is not cut off in the middle of it', async () => {
    noteDemoStarted()
    open()
    await startAForm()
    expect(spentDemos().demos).toBe(1)
    await click(screen.getByRole('button', { name: 'write the first answer' }))
    // Nothing is left now, and the form is still on screen, working: no spent screen over it.
    expect(spentDemos().demos).toBe(2)
    expect(demosLeft(spentDemos())).toBe(0)
    expect(screen.getByTestId('form-screen')).toBeTruthy()
    expect(document.querySelector('.kd-spent')).toBeNull()
    // They can finish it, and the ending is theirs too.
    await click(screen.getByRole('button', { name: 'say yes' }))
    expect(await screen.findByText('Demo complete')).toBeTruthy()
    expect(spentDemos().demos).toBe(2)
  })

  it('with nothing left, the welcome says so before a new form opens, and there is nothing to start', async () => {
    noteDemoStarted()
    noteDemoStarted()
    const { container } = open()
    expect(container.querySelector('.kd-spent')).not.toBeNull()
    expect(screen.queryByRole('button', { name: T.demoMoneyTitle })).toBeNull()
    expect(screen.queryByTestId('form-screen')).toBeNull()
    expect(pill(container)).toContain('0 of 2 demos left')
    expect(spentDemos().demos).toBe(2)
  })

  it('after the last form is finished, the next welcome shows the spent screen', async () => {
    noteDemoStarted()
    const { container } = open()
    await startAForm()
    await click(screen.getByRole('button', { name: 'write the first answer' }))
    await click(screen.getByRole('button', { name: 'say yes' }))
    await click(await screen.findByRole('button', { name: T.kioskDone }))
    expect(container.querySelector('.kd-spent')).not.toBeNull()
    expect(screen.queryByTestId('form-screen')).toBeNull()
    expect(spentDemos().demos).toBe(2)
  })
})

describe('a form that made no request (the drawn example) also ends with "Demo complete"', () => {
  it('shows Demo complete and Give feedback over the form screen, which still says nothing was sent', async () => {
    open()
    await startAForm()
    await click(screen.getByRole('button', { name: 'write the first answer' }))
    // The stand-in's yes names a form the demo has no request for.
    await click(screen.getByRole('button', { name: 'say yes to the drawn form' }))
    expect(await screen.findByText('Demo complete')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Give feedback' })).toBeTruthy()
    expect(screen.getByTestId('form-screen')).toBeTruthy()
  })

  it('"New Form" starts a new form: the ending goes, and one more demo is spent at its first answer', async () => {
    open()
    await startAForm()
    await click(screen.getByRole('button', { name: 'write the first answer' }))
    await click(screen.getByRole('button', { name: 'say yes to the drawn form' }))
    expect(await screen.findByText('Demo complete')).toBeTruthy()
    expect(spentDemos().demos).toBe(1)
    await click(screen.getByRole('button', { name: 'new form' }))
    expect(screen.queryByText('Demo complete')).toBeNull()
    expect(spentDemos().demos).toBe(1)
    await click(screen.getByRole('button', { name: 'write the first answer' }))
    expect(spentDemos().demos).toBe(2)
  })

  it('with no demo left, the form screen is told another cannot be started', async () => {
    noteDemoStarted()
    open()
    await startAForm()
    expect(screen.getByTestId('form-screen').getAttribute('data-can-fill-another')).toBe('true')
    await click(screen.getByRole('button', { name: 'write the first answer' }))
    expect(screen.getByTestId('form-screen').getAttribute('data-can-fill-another')).toBe('false')
  })
})

describe('the seconds in the feedback are for one form only', () => {
  afterEach(() => vi.useRealTimers())

  it('a second form (New Form) is timed from when it began, not from the first hand-over', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 2, 10, 0, 0) })
    const facts = vi.mocked(formFirstFacts)
    facts.mockClear()
    open()
    await startAForm()
    await click(screen.getByRole('button', { name: 'write the first answer' }))
    vi.setSystemTime(new Date(2026, 11, 2, 10, 5, 0))
    await click(screen.getByRole('button', { name: 'say yes to the drawn form' }))
    expect(facts.mock.calls[0][0].endedAt - facts.mock.calls[0][0].startedAt).toBe(300_000)
    expect(await screen.findByText('Demo complete')).toBeTruthy()
    // A minute passes on the ending, then New Form, and the second form takes forty seconds.
    vi.setSystemTime(new Date(2026, 11, 2, 10, 6, 0))
    await click(screen.getByRole('button', { name: 'new form' }))
    vi.setSystemTime(new Date(2026, 11, 2, 10, 6, 40))
    await click(screen.getByRole('button', { name: 'say yes to the drawn form' }))
    const second = facts.mock.calls[1][0]
    expect(second.endedAt - second.startedAt).toBe(40_000)
  })
})

describe('the history entry of an open form', () => {
  const EXAMPLE = 'sample-account-opening-v1'
  const spentEntry = { assisaForm: EXAMPLE, language: 'en', reopens: true, spent: true }
  const at = (state: unknown, address: string) => window.history.replaceState(state, '', address)
  const firstAnswer = () => click(screen.getByRole('button', { name: 'write the first answer' }))
  /** How the browser says this page was reached ('reload', or 'navigate' for anything else). */
  const reachedBy = (type: string) => {
    Object.defineProperty(window.performance, 'getEntriesByType', { configurable: true, value: () => [{ type }] })
  }
  beforeEach(() => {
    at(null, '/try')
    reachedBy('navigate')
  })
  afterEach(() => at(null, '/try'))

  it('is one entry for the form, marked with the form and the language and never with a word the visitor said', async () => {
    const before = window.history.length
    open()
    await startAForm()
    expect(window.history.length).toBe(before + 1)
    expect(window.history.state).toMatchObject({ assisaForm: 'txn-complaint', reopens: false })
    expect(Object.keys(window.history.state as object).sort()).toEqual(['assisaForm', 'language', 'reopens'])
    // Only a form that can be built again from its ID goes in the address.
    expect(window.location.search).toBe('')
  })

  it('is marked spent at the first answer, counts nothing at a second, and loses the mark at the yes', async () => {
    open()
    await startAForm()
    await firstAnswer()
    expect((window.history.state as { spent?: boolean }).spent).toBe(true)
    await firstAnswer()
    expect(spentDemos().demos).toBe(1)
    await click(screen.getByRole('button', { name: 'say yes to the drawn form' }))
    expect((window.history.state as { spent?: boolean }).spent).toBe(false)
  })

  it('opens again on a reload of a form still being filled, and spends nothing more', async () => {
    noteDemoStarted()
    noteDemoStarted()
    at(spentEntry, `/try?form=${EXAMPLE}`)
    reachedBy('reload')
    open()
    await screen.findByTestId('form-screen')
    await firstAnswer()
    expect(spentDemos().demos).toBe(2)
    expect(window.history.state).toMatchObject({ assisaForm: EXAMPLE, spent: true, deepLink: true })
  })

  it('reached any other way is a new demo: with none left the welcome shows and the address is cleaned', async () => {
    noteDemoStarted()
    noteDemoStarted()
    at(spentEntry, `/try?form=${EXAMPLE}`)
    open()
    await act(async () => {})
    expect(screen.queryByTestId('form-screen')).toBeNull()
    expect(window.location.search).toBe('')
    expect(window.history.state).toBeNull()
  })

  it('reached any other way with a demo left, it opens and its first answer spends one', async () => {
    noteDemoStarted()
    at(spentEntry, `/try?form=${EXAMPLE}`)
    open()
    await screen.findByTestId('form-screen')
    expect((window.history.state as { spent?: boolean }).spent).toBeUndefined()
    await firstAnswer()
    expect(spentDemos().demos).toBe(2)
  })
})
