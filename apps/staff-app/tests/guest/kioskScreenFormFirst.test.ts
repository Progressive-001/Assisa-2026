// @vitest-environment jsdom
// The signed-in branch kiosk (ui/screens/KioskScreen.tsx): when the customer picks a form, the form screen is mounted in
// the kiosk's own tree, listening on the device (the standalone page it used to go to knew nothing of Bank Privacy
// Mode), and when the customer is done the kiosk goes back to its welcome. The kiosk's pickers, the form screen, the
// store and the server's status are fakes: nothing is sent.
import { createElement } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setGuest } from '../../src/features/guest/guest'
import { setServerPrivacy } from '../../src/features/privacy/bankMode'

type Given = { listen?: string; formId?: string; initialForm?: { id?: string }; onExit?: () => void }
const given: Given[] = []
vi.mock('../../../form-first/src/pages/TryPage', () => ({
  TryPage: (props: Given) => {
    given.push(props)
    return createElement('button', { 'data-testid': 'screen', onClick: props.onExit }, 'form screen')
  },
}))

// The kiosk's own pickers: one button that picks the complaint, as a tile does.
const picked: Array<{ key: number }> = []
vi.mock('../../src/ui/screens/KioskB', () => ({
  default: (props: { onOpenForm?: (formId?: string, handed?: unknown, language?: 'en' | 'pcm', situation?: string) => void }) => {
    picked.push({ key: picked.length })
    return createElement('button', { 'data-testid': 'welcome', onClick: () => props.onOpenForm?.('txn-complaint', undefined, 'pcm', 'A money problem') }, 'welcome')
  },
  Finish: () => null,
}))
vi.mock('../../src/features/voice/useVoice', () => ({ useVoicePreload: () => undefined }))
vi.mock('../../src/features/voice/tts/cloudTts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/voice/tts/cloudTts')>()),
  probeVoice: async () => undefined,
}))
const session = { name: 'Ada', email: 'ada@bank.example', branch: 'Ikeja' }
vi.mock('../../src/app/store', () => ({
  useStore: () => ({ session, startKiosk: vi.fn(), wipe: vi.fn(), retrySave: vi.fn(), requests: [], saving: { state: 'saved', savedIds: new Set(), confirmedIds: new Set(), unsaved: 0, savedAt: 0 } }),
}))

import KioskScreen from '../../src/ui/screens/KioskScreen'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const settle = async () => {
  for (let i = 0; i < 8; i++) await act(async () => Promise.resolve())
}

beforeEach(() => {
  given.length = 0
  picked.length = 0
  window.localStorage.setItem('assisa-kiosk-started', '1')
  setGuest(false)
  setServerPrivacy(null)
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}), headers: new Headers() })))
})
afterEach(() => {
  cleanup()
  window.localStorage.removeItem('assisa-kiosk-started')
  setServerPrivacy(null)
  vi.unstubAllGlobals()
})

describe('the signed-in kiosk', () => {
  it('opens the form screen in its own tree, in the language chosen, listening on the device', async () => {
    render(createElement(KioskScreen))
    await act(async () => screen.getByTestId('welcome').click())
    await settle()
    expect(screen.getByTestId('screen')).toBeTruthy()
    expect(screen.queryByTestId('welcome')).toBeNull()
    expect(given[0].listen).toBe('on-device')
    expect(given[0].formId).toBe('txn-complaint')
    // The complaint is drawn from what the kiosk holds, never fetched from the public demo's address.
    expect(given[0].initialForm?.id).toBe('txn-complaint')
  })

  it('goes back to the welcome when the customer leaves the form screen', async () => {
    render(createElement(KioskScreen))
    await act(async () => screen.getByTestId('welcome').click())
    await settle()
    await act(async () => screen.getByTestId('screen').click())
    await settle()
    expect(screen.getByTestId('welcome')).toBeTruthy()
    expect(screen.queryByTestId('screen')).toBeNull()
  })
})
