// @vitest-environment jsdom
// The /try welcome (design F): a pill for each choice the demo offers, in place of the Start button.
// A tap on a pill starts in the language on screen and does what the tile did, in one go. The real
// kiosk screen, with the store and the voice stood in for: nothing is sent, nothing is spent.
import { createElement } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setGuest } from '../../src/features/guest/guest'
import { forgetSpent } from '../../src/features/guest/spent'

vi.mock('../../src/features/voice/useVoice', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../src/features/voice/useVoice')>()), useVoicePreload: () => undefined }))
vi.mock('../../src/features/voice/tts/cloudTts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/voice/tts/cloudTts')>()),
  probeVoice: async () => undefined,
}))
const session = { name: 'Guest demo', email: '', branch: 'Sandbox Bank' }
vi.mock('../../src/app/store', () => ({
  useStore: () => ({ session, forms: [], startKiosk: vi.fn(), wipe: vi.fn(), patch: vi.fn(), setValue: vi.fn(), say: vi.fn(), retrySave: vi.fn(), requests: [], saving: { state: 'saved', savedIds: new Set(), confirmedIds: new Set(), unsaved: 0, savedAt: 0 } }),
}))

import { WORKFLOW } from '../../src/data/workflow'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'
import KioskB from '../../src/ui/screens/KioskB'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const settle = async () => {
  for (let i = 0; i < 8; i++) await act(async () => Promise.resolve())
}

/** The bank's one example form, as the server lists it. */
const EXAMPLE = { ...WORKFLOW, id: 'sandbox-account', name: 'Account opening' }
const opened = vi.fn()
const show = async (demo: { selfPlaying?: boolean } = {}) => {
  render(createElement(KioskB, { demo: { onGetStarted: () => {}, ...demo }, onNext: () => {}, onLeave: () => {}, onOpenForm: opened }))
  await settle()
}
const pill = (name: string) => screen.getByRole('button', { name })

beforeEach(() => {
  Element.prototype.scrollTo = () => undefined
  opened.mockClear()
  forgetSpent()
  setGuest(true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }))
  vi.stubGlobal('fetch', vi.fn(async (url: string) => (url === '/api/demo/forms' ? new Response(JSON.stringify({ forms: [EXAMPLE] })) : new Response('{}', { status: 404 }))))
})
afterEach(() => {
  cleanup()
  forgetSpent()
  setGuest(false)
  vi.unstubAllGlobals()
})

describe('the /try welcome', () => {
  it('asks what they came for, with one pill for each choice the picker offers, and no Start', async () => {
    await show()
    expect(screen.getByRole('heading', { name: EN.kioskForm })).toBeTruthy()
    expect(pill('Account opening')).toBeTruthy()
    expect(pill(EN.demoMoneyTitle)).toBeTruthy()
    expect(pill(EN.demoOwnFormTitle)).toBeTruthy()
    expect(screen.queryByRole('button', { name: EN.kioskStartIn })).toBeNull()
    // She does not listen before a tap, so the line under the pills does not say so.
    expect(screen.getByText(EN.demoTapOne)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/I’m listening/)
    // The privacy note names no model.
    expect(document.body.textContent).toContain(EN.demoPrivacy)
    expect(document.body.textContent).not.toMatch(/OpenAI|Gemini|GPT/i)
  })

  it('a tap on the form pill opens that form, in English, in one go', async () => {
    await show()
    await act(async () => pill('Account opening').click())
    await settle()
    expect(opened).toHaveBeenCalledTimes(1)
    expect(opened.mock.calls[0][0]).toBe('sandbox-account')
    expect(opened.mock.calls[0][2]).toBe('en')
  })

  it('in Pidgin, the pills and the form are in Pidgin', async () => {
    await show()
    await act(async () => screen.getByRole('button', { name: 'Pidgin' }).click())
    await settle()
    expect(screen.getByRole('heading', { name: PCM.kioskForm })).toBeTruthy()
    expect(screen.getByText(PCM.demoTapOne)).toBeTruthy()
    await act(async () => pill(PCM.demoMoneyTitle).click())
    await settle()
    // A money problem goes on to the situations, in Pidgin, with no form opened yet.
    expect(opened).not.toHaveBeenCalled()
    expect(screen.getByRole('group', { name: PCM.demoPick })).toBeTruthy()
    cleanup()
    await show()
    await act(async () => screen.getByRole('button', { name: 'Pidgin' }).click())
    await act(async () => pill('Account opening').click())
    await settle()
    expect(opened.mock.calls[0][2]).toBe('pcm')
  })

  it('the website’s walkthrough keeps its Start button', async () => {
    await show({ selfPlaying: true })
    expect(screen.getByRole('button', { name: EN.kioskStartIn })).toBeTruthy()
    expect(screen.queryByRole('button', { name: EN.demoMoneyTitle })).toBeNull()
  })
})
