// @vitest-environment jsdom
// One demo is one form started. The kiosk's demo (KioskDemo) spends one when a form is handed over to
// the form screen, and nothing more: finishing or leaving a form costs nothing. A visitor is never cut
// off in the middle of a form: when nothing is left, the welcome says so before the next one starts.
// The form screen itself is a stand-in here, with a button to confirm and one to leave. No network.
import { createElement, type ComponentProps } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StoreProvider } from '../../src/app/store/StoreProvider'
import { setGuest, setGuestDemo } from '../../src/features/guest/guest'
import { demosLeft, forgetSpent, noteDemoStarted, spentDemos } from '../../src/features/guest/spent'
import { linesFor } from '../../src/features/language/lines'
import KioskDemo from '../../src/ui/screens/KioskDemo'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// The form screen: a stand-in that can say yes (with a result) or leave.
vi.mock('../../../form-first/src/pages/TryPage', async () => {
  const { createElement: h } = await import('react')
  return {
    TryPage: (props: { onConfirmed?: (r: unknown) => void; onExit?: () => void }) =>
      h('div', { 'data-testid': 'form-screen' }, [
        h('button', { key: 'yes', onClick: () => props.onConfirmed?.({ formId: 'txn-complaint', values: { customerName: 'Amina Bello' }, answers: 4, correctedFieldIds: [], confirmedAt: '2026-12-02T09:30:00.000Z' }) }, 'say yes'),
        h('button', { key: 'out', onClick: () => props.onExit?.() }, 'leave the form'),
      ]),
  }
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
/** From the welcome to the form screen: Start, then the first made-up situation. */
const startAForm = async () => {
  await click(await screen.findByRole('button', { name: /start in english/i }))
  const situations = await screen.findByLabelText(T.demoPick)
  await click(situations.querySelectorAll('button')[0] as HTMLElement)
  return screen.findByTestId('form-screen')
}

describe('one demo is one form started', () => {
  it('handing a form to the form screen spends one, and the pill says so on the next welcome', async () => {
    const { container } = open()
    expect(pill(container)).toContain('2free demos')
    await startAForm()
    expect(spentDemos().demos).toBe(1)
    expect(demosLeft(spentDemos())).toBe(1)
    // Leaving the form: back at the welcome, with one left, and nothing more spent.
    await click(screen.getByRole('button', { name: 'leave the form' }))
    expect(spentDemos().demos).toBe(1)
    expect(pill(container)).toContain('1of 2 left')
  })

  it('finishing a form (a yes, then Done) spends nothing more', async () => {
    open()
    await startAForm()
    expect(spentDemos().demos).toBe(1)
    await click(screen.getByRole('button', { name: 'say yes' }))
    // The ending: Demo complete, with Done.
    expect(await screen.findByText('Demo complete')).toBeTruthy()
    expect(spentDemos().demos).toBe(1)
    await click(screen.getByRole('button', { name: T.kioskDone }))
    expect(spentDemos().demos).toBe(1)
  })

  it('the second form spends the second, and the visitor is not cut off in the middle of it', async () => {
    noteDemoStarted()
    open()
    await startAForm()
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

  it('with nothing left, the welcome says so before a new form starts, and there is nothing to start', async () => {
    noteDemoStarted()
    noteDemoStarted()
    const { container } = open()
    expect(container.querySelector('.kd-spent')).not.toBeNull()
    expect(screen.queryByRole('button', { name: /start in english/i })).toBeNull()
    expect(screen.queryByTestId('form-screen')).toBeNull()
    expect(pill(container)).toContain('0of 2 left')
    expect(spentDemos().demos).toBe(2)
  })

  it('after the last form is finished, the next welcome shows the spent screen', async () => {
    noteDemoStarted()
    const { container } = open()
    await startAForm()
    await click(screen.getByRole('button', { name: 'say yes' }))
    await click(await screen.findByRole('button', { name: T.kioskDone }))
    expect(container.querySelector('.kd-spent')).not.toBeNull()
    expect(screen.queryByTestId('form-screen')).toBeNull()
    expect(spentDemos().demos).toBe(2)
  })
})
