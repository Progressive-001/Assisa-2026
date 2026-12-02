// @vitest-environment jsdom
// The signed-in branch kiosk (ui/screens/KioskScreen.tsx): when the customer picks a form, the form screen is mounted in
// the kiosk's own tree, listening on the device (the standalone page it used to go to knew nothing of Bank Privacy
// Mode), and when the customer is done the kiosk goes back to its welcome. The form screen, the
// store and the server's status are fakes: nothing is sent. The kiosk's own welcome and tiles (KioskB) are the real ones.
import { createElement } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setGuest } from '../../src/features/guest/guest'
import { setServerPrivacy } from '../../src/features/privacy/bankMode'

type Given = { listen?: string; formId?: string; initialLanguage?: string; initialForm?: { id?: string }; onExit?: () => void }
const given: Given[] = []
vi.mock('../../../form-first/src/pages/TryPage', () => ({
  TryPage: (props: Given) => {
    given.push(props)
    return createElement('button', { 'data-testid': 'screen', onClick: props.onExit }, 'form screen')
  },
}))

vi.mock('../../src/features/voice/useVoice', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../src/features/voice/useVoice')>()), useVoicePreload: () => undefined }))
vi.mock('../../src/features/voice/tts/cloudTts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/voice/tts/cloudTts')>()),
  probeVoice: async () => undefined,
}))
const session = { name: 'Ada', email: 'ada@bank.example', branch: 'Ikeja' }
vi.mock('../../src/app/store', () => ({
  useStore: () => ({ session, forms: [{ status: 'published', form: SAMPLE_FORM }], startKiosk: vi.fn(), wipe: vi.fn(), patch: vi.fn(), setValue: vi.fn(), say: vi.fn(), retrySave: vi.fn(), requests: [], saving: { state: 'saved', savedIds: new Set(), confirmedIds: new Set(), unsaved: 0, savedAt: 0 } }),
}))

import { SAMPLE_FORM } from '../../src/data/sampleForm'
import { WORKFLOW } from '../../src/data/workflow'
import { linesFor } from '../../src/features/language/lines'
import KioskScreen from '../../src/ui/screens/KioskScreen'

// The real welcome and tiles: "Start in English", then the complaint's tile (with a published form beside it, so the
// kiosk shows its tiles).
const pickComplaint = async () => {
  await settle()
  await act(async () => screen.getByRole('button', { name: linesFor('en').kioskStartIn }).click())
  await settle()
  await act(async () => screen.getByRole('button', { name: new RegExp(WORKFLOW.name) }).click())
  await settle()
}

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const settle = async () => {
  for (let i = 0; i < 8; i++) await act(async () => Promise.resolve())
}

beforeEach(() => {
  // jsdom draws nothing: the kiosk scrolls its open question into view.
  Element.prototype.scrollTo = () => undefined
  given.length = 0
  window.localStorage.setItem('assisa-kiosk-started', '1')
  setGuest(false)
  setServerPrivacy(null)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }))
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}), headers: new Headers() })))
})
afterEach(() => {
  cleanup()
  window.localStorage.removeItem('assisa-kiosk-started')
  setServerPrivacy(null)
  vi.unstubAllGlobals()
})

describe('the signed-in kiosk', () => {
  it('opens the form screen in its own tree, in the language chosen on the real welcome, listening on the device', async () => {
    render(createElement(KioskScreen))
    await pickComplaint()
    expect(screen.getByTestId('screen')).toBeTruthy()
    expect(screen.queryByRole('button', { name: linesFor('en').kioskStartIn })).toBeNull()
    expect(given[0].listen).toBe('on-device')
    expect(given[0].formId).toBe('txn-complaint')
    expect(given[0].initialLanguage).toBe('en')
    // The complaint is drawn from what the kiosk holds, never fetched from the public demo's address.
    expect(given[0].initialForm?.id).toBe('txn-complaint')
  })

  it('goes back to the welcome when the customer leaves the form screen', async () => {
    render(createElement(KioskScreen))
    await pickComplaint()
    await act(async () => screen.getByTestId('screen').click())
    await settle()
    expect(screen.getByRole('button', { name: linesFor('en').kioskStartIn })).toBeTruthy()
    expect(screen.queryByTestId('screen')).toBeNull()
  })
})
