// @vitest-environment jsdom
// The /try welcome when the list of the bank's forms has not come (the server is slow, or failed).
// The welcome then has two pills, a money problem and the upload, and each must still do what it says.
// (A file of its own: the list is fetched once and kept, so this needs a run where it never arrives.)
import { createElement } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setGuest } from '../../src/features/guest/guest'
import { forgetSpent } from '../../src/features/guest/spent'

// The real kiosk screen, with the store and the voice stood in for: nothing is sent, nothing is spent.
vi.mock('../../src/features/voice/useVoice', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../src/features/voice/useVoice')>()), useVoicePreload: () => undefined }))
vi.mock('../../src/features/voice/tts/cloudTts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/voice/tts/cloudTts')>()),
  probeVoice: async () => undefined,
}))
const session = { name: 'Guest demo', email: '', branch: 'Sandbox Bank' }
vi.mock('../../src/app/store', () => ({
  useStore: () => ({ session, forms: [], startKiosk: vi.fn(), wipe: vi.fn(), patch: vi.fn(), setValue: vi.fn(), say: vi.fn(), retrySave: vi.fn(), requests: [], saving: { state: 'saved', savedIds: new Set(), confirmedIds: new Set(), unsaved: 0, savedAt: 0 } }),
}))

import { EN } from '../../src/features/language/lines/en'
import { cancelRise, riseTo } from '../../src/lib/riseBridge'
import KioskB from '../../src/ui/screens/KioskB'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const settle = async () => {
  for (let i = 0; i < 8; i++) await act(async () => Promise.resolve())
}
const pill = (name: string) => screen.getByRole('button', { name })

beforeEach(() => {
  Element.prototype.scrollTo = () => undefined
  forgetSpent()
  setGuest(true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }))
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))
})
afterEach(() => {
  cleanup()
  forgetSpent()
  setGuest(false)
  vi.unstubAllGlobals()
})

describe('the /try welcome without the bank’s forms', () => {
  it('still offers a money problem and the upload', async () => {
    render(createElement(KioskB, { demo: { onGetStarted: () => {} }, onNext: () => {}, onLeave: () => {}, onOpenForm: () => {} }))
    await settle()
    expect(pill(EN.demoMoneyTitle)).toBeTruthy()
    expect(pill(EN.demoOwnFormTitle)).toBeTruthy()
  })

  it('the upload pill opens the upload step, never the money question, and nothing is left hidden', async () => {
    const { container } = render(createElement(KioskB, { demo: { onGetStarted: () => {} }, onNext: () => {}, onLeave: () => {}, onOpenForm: () => {} }))
    await settle()
    await act(async () => pill(EN.demoOwnFormTitle).click())
    await settle()
    expect(container.querySelector('.kdo-sheet .kdo-open')).not.toBeNull()
    expect(screen.queryByRole('group', { name: EN.demoPick })).toBeNull()
    expect(container.querySelector('.kd-peek.is-rising')).toBeNull()
    // And the way back shows the welcome whole again: its words are not left faded out.
    await act(async () => screen.getByRole('button', { name: EN.demoBack }).click())
    await settle()
    expect(screen.getByRole('heading', { name: EN.kioskForm })).toBeTruthy()
    expect(container.querySelector('.kd-peek.is-rising')).toBeNull()
  })

  it('a money problem asks its second question with every pill in reach', async () => {
    const { container } = render(createElement(KioskB, { demo: { onGetStarted: () => {} }, onNext: () => {}, onLeave: () => {}, onOpenForm: () => {} }))
    await settle()
    await act(async () => pill(EN.demoMoneyTitle).click())
    await settle()
    expect(screen.getByRole('group', { name: EN.demoPick })).toBeTruthy()
    expect(container.querySelector('.kd-peek.is-rising')).toBeNull()
  })
})

describe('the hand-over, where nothing may move (tests, reduced motion)', () => {
  it('swaps the screens at once, then says it is over, and leaves nothing on the page', () => {
    const sheet = document.createElement('div')
    document.body.append(sheet)
    const order: string[] = []
    riseTo(sheet, () => order.push('go'), () => order.push('after'))
    expect(order).toEqual(['go', 'after'])
    expect(document.querySelector('.kp-bridge-cover, .kp-bridge-sheet, .kp-bridge-bar')).toBeNull()
    expect(sheet.style.visibility).toBe('')
    sheet.remove()
  })

  it('can be told to stop when no hand-over is under way', () => {
    expect(() => cancelRise()).not.toThrow()
  })
})
