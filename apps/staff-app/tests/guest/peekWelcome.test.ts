// @vitest-environment jsdom
// The /try welcome (design F): a pill for each choice the demo offers, in place of the Start button.
// A tap on a pill starts in the language on screen and does what the tile did, in one go. The real
// kiosk screen, with the store and the voice stood in for: nothing is sent, nothing is spent.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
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

  it('keeps the switch in the top bar, and draws her line as the design’s lime wave, not the dotted strip', async () => {
    const { container } = render(createElement(KioskB, { demo: { onGetStarted: () => {} }, onNext: () => {}, onLeave: () => {}, onOpenForm: opened }))
    await settle()
    const bar = container.querySelector('.kb-bar') as HTMLElement
    expect(bar.querySelector('.kp-langslot [role="group"][aria-label="Language"]')).not.toBeNull()
    expect(container.querySelectorAll('[role="group"][aria-label="Language"]')).toHaveLength(1)
    expect(container.querySelector('.kp-wave svg path')).not.toBeNull()
    expect(container.querySelector('.turn-line')).toBeNull()
    // The design's switch has five languages: the three not built yet are there, greyed, and do nothing.
    expect([...bar.querySelectorAll('.kb-lang')].map((b) => b.textContent)).toEqual(['English', 'Pidgin', 'Yorùbá', 'Igbo', 'Hausa'])
    expect(bar.querySelectorAll('.kb-lang.is-soon:disabled')).toHaveLength(3)
    // Nothing the design does not have: no speaker, no coming-soon row, no link under the pills.
    expect(container.querySelector('.kd-hear')).toBeNull()
    expect(container.querySelector('.kb-wsoon')).toBeNull()
    expect(container.querySelector('.kp-privacy a')).toBeNull()
    expect(bar.querySelector('.kd-pill')?.textContent).toBe('2 of 2 demos left')
  })

  it('never leaves the welcome by itself: only a pill (or the switch) moves it on', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    try {
      await show()
      for (let i = 0; i < 12; i++) await act(async () => vi.advanceTimersByTimeAsync(10_000))
      expect(opened).not.toHaveBeenCalled()
      expect(screen.getByRole('heading', { name: EN.kioskForm })).toBeTruthy()
      expect(pill(EN.demoMoneyTitle)).toBeTruthy()
      expect(screen.queryByRole('group', { name: EN.demoPick })).toBeNull()
      // The switch changes the language on screen and nothing else.
      await act(async () => screen.getByRole('button', { name: 'Pidgin' }).click())
      await act(async () => vi.advanceTimersByTimeAsync(60_000))
      expect(screen.getByRole('heading', { name: PCM.kioskForm })).toBeTruthy()
      expect(opened).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('a money problem lands on the situations, still in the dark look', async () => {
    const { container } = render(createElement(KioskB, { demo: { onGetStarted: () => {} }, onNext: () => {}, onLeave: () => {}, onOpenForm: opened }))
    await settle()
    await act(async () => pill(EN.demoMoneyTitle).click())
    await settle()
    expect(screen.getByRole('group', { name: EN.demoPick })).toBeTruthy()
    expect(container.querySelector('.kb')?.classList.contains('is-peek')).toBe(true)
  })

  it('the upload pill lands on the upload step alone, in the dark look, with a way back to the welcome', async () => {
    const { container } = render(createElement(KioskB, { demo: { onGetStarted: () => {} }, onNext: () => {}, onLeave: () => {}, onOpenForm: opened }))
    await settle()
    await act(async () => pill(EN.demoOwnFormTitle).click())
    await settle()
    const root = container.querySelector('.kb') as HTMLElement
    expect(root.classList.contains('is-peek')).toBe(true)
    expect(container.querySelector('.kdo-sheet .kdo-open')).not.toBeNull()
    // Not the list of tiles it sits under, and not her question or the "your turn" line.
    expect(container.querySelector('.kb-tiles-form')).toBeNull()
    expect(container.querySelector('.kb-dock')).toBeNull()
    expect(screen.queryByText(EN.demoMoneyTitle)).toBeNull()
    await act(async () => screen.getByRole('button', { name: EN.demoBack }).click())
    await settle()
    expect(screen.getByRole('heading', { name: EN.kioskForm })).toBeTruthy()
    expect(pill(EN.demoMoneyTitle)).toBeTruthy()
  })

  it('the website’s walkthrough keeps its Start button', async () => {
    await show({ selfPlaying: true })
    expect(screen.getByRole('button', { name: EN.kioskStartIn })).toBeTruthy()
    expect(screen.queryByRole('button', { name: EN.demoMoneyTitle })).toBeNull()
  })
})

describe('the /try welcome’s stylesheet (the colours and sizes a browser check found wrong)', () => {
  const css = readFileSync(join(__dirname, '..', '..', 'src', 'styles', 'kiosk', 'kiosk-peek.css'), 'utf8').replace(/\r\n/g, '\n')
  const rule = (selector: string) => css.slice(css.indexOf(`${selector} {`), css.indexOf('}', css.indexOf(`${selector} {`)))

  it('says "What did you come for?" in white, on the dark', () => {
    expect(rule('.kp-title')).toContain('color: var(--color-paper)')
  })

  it('greys the languages that are not built yet, and has no coming-soon row or speaker', () => {
    expect(css).toContain('.kb.is-peek .kb-lang.is-soon,')
    expect(css).not.toContain('kb-wsoon')
    expect(css).not.toContain('kd-hear')
  })

  it('gives a phone or a tablet one language button in place of the five', () => {
    const small = css.slice(css.indexOf('@media (max-width: 1000px)'))
    expect(small).toMatch(/\.kb\.is-peek \.kb-langs \{\s+display: none;/)
    expect(small).toMatch(/\.kp-langpick \{\s+display: flex;/)
  })

  it('gives the logo its lime tile with a dark A', () => {
    const logo = rule('.kb.is-peek .kb-brand .kiosk-mark')
    expect(logo).toContain('background: var(--color-acid-lime)')
    expect(logo).toContain('color: var(--color-void)')
  })

  it('moves her line only while she speaks, and not at all with reduced motion', () => {
    expect(css).toContain('.kp-wave.is-speaking svg {')
    expect(css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))).toContain('.kp-wave.is-speaking svg')
  })
})
