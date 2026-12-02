// @vitest-environment jsdom
// The form screen on the signed-in branch kiosk (ui/screens/KioskFormFirst.tsx): mounted in the kiosk's own React
// tree, so that where the customer's voice is heard follows Bank Privacy Mode, and so that what the customer confirms
// becomes the kiosk's real request. The form screen, the store and the server's status are fakes: nothing is sent.
import { createElement } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COMPLAINT_FORM } from '../../src/data/complaintForm'
import { confirmedFromScreen, type ScreenResult } from '../../src/features/guest/formFirstEnd'
import { setGuest } from '../../src/features/guest/guest'
import { linesFor } from '../../src/features/language/lines'
import { setServerPrivacy } from '../../src/features/privacy/bankMode'
import type { AssistedRequest } from '../../src/types'

// What the form screen was given, each time it was drawn.
type Given = { listen?: string; privacyMode?: boolean; formId?: string; initialForm?: { id?: string }; confirmedLine?: string; understand?: unknown; guard?: unknown; onConfirmed?: (r: ScreenResult) => void; onExit?: () => void }
const given: Given[] = []
vi.mock('../../../form-first/src/pages/TryPage', () => ({
  TryPage: (props: Given) => {
    given.push(props)
    return createElement('p', { 'data-testid': 'screen' }, props.confirmedLine ?? 'form screen')
  },
}))

// The status call: what the server will say, or that it cannot be reached.
let statusSays: unknown = null
const asked = vi.fn()
vi.mock('../../src/features/voice/tts/cloudTts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/voice/tts/cloudTts')>()),
  probeVoice: async () => {
    asked()
    const { privacyFromStatus } = await import('../../src/features/privacy/bankMode')
    setServerPrivacy(privacyFromStatus(statusSays))
  },
}))

const startKiosk = vi.fn()
const wipe = vi.fn()
const retrySave = vi.fn()
let requests: AssistedRequest[] = []
let confirmedIds = new Set<string>()
let saving = 'saved'
// (The real store gives the same session each time: a new one each render would restart every effect that reads it.)
const session = { name: 'Ada', email: 'ada@bank.example', branch: 'Ikeja' }
vi.mock('../../src/app/store', () => ({
  useStore: () => ({
    session,
    startKiosk,
    wipe,
    retrySave,
    requests,
    saving: { state: saving, savedIds: new Set(), confirmedIds, unsaved: 0, savedAt: 0 },
  }),
}))

import { listenWhere } from '../../src/features/privacy/useListenMode'
import { openedFormFor } from '../../src/features/kiosk/openedForm'
import KioskFormFirst from '../../src/ui/screens/KioskFormFirst'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const blank = (): AssistedRequest => ({
  id: 'AR-KIOSK1',
  workflowId: 'txn-complaint',
  branch: 'Ikeja',
  staffName: 'Ada',
  createdAt: 1_000,
  status: 'draft',
  phase: 'greet',
  asking: null,
  chat: [],
  notice: null,
  identity: { state: 'not-checked' },
  narrative: '',
  quarantined: 0,
  values: {},
  version: 0,
  confirmedVersion: null,
  handoff: 'print',
  channel: 'kiosk',
  idempotencyKey: 'key',
  audit: [],
})
const result: ScreenResult = {
  values: { customerName: 'MUSA BELLO', accountNumber: '3019283746', phone: '07062229090', 'complaintType:ATM debited, no cash': true, txnDate: '28112026', amount: '20000', description: 'The ATM did not give me cash' },
  correctedFieldIds: [],
  how: 'voice',
  answers: 6,
  confirmedAt: '2026-12-02T09:30:00.000Z',
}
const filled = confirmedFromScreen(blank(), COMPLAINT_FORM, result)

const settle = async () => {
  for (let i = 0; i < 8; i++) await act(async () => Promise.resolve())
}
const draw = (onDone = vi.fn()) => render(createElement(KioskFormFirst, { opened: { formId: 'txn-complaint', initialForm: openedFormFor('txn-complaint', undefined, 'en').initialForm, language: 'en' }, onDone }))
const last = () => given[given.length - 1]

beforeEach(() => {
  given.length = 0
  statusSays = null
  requests = []
  confirmedIds = new Set()
  saving = 'saved'
  startKiosk.mockReset()
  wipe.mockReset()
  retrySave.mockReset()
  asked.mockReset()
  setGuest(false)
  setServerPrivacy(null)
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}), headers: new Headers() })))
})
afterEach(() => {
  cleanup()
  setServerPrivacy(null)
  vi.unstubAllGlobals()
})

describe('where the signed-in kiosk hears the customer', () => {
  it('is on this tablet from the first render, before the server has said anything', async () => {
    draw()
    await settle()
    expect(given.length).toBeGreaterThan(0)
    expect(given[0].listen).toBe('on-device')
  })

  it('stays on this tablet when the server says it is in Bank Privacy Mode, and says the mode', async () => {
    statusSays = { privacy: { bank: true }, demo: { open: false } }
    draw()
    await settle()
    expect(last().listen).toBe('on-device')
    expect(last().privacyMode).toBe(true)
  })

  it('stays on this tablet when the server cannot be reached, and asks again later', async () => {
    vi.useFakeTimers()
    statusSays = null
    draw()
    await settle()
    expect(last().listen).toBe('on-device')
    const first = asked.mock.calls.length
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_500)
    })
    expect(asked.mock.calls.length).toBeGreaterThan(first)
    expect(last().listen).toBe('on-device')
    vi.useRealTimers()
  })

  it('goes to the cloud only once the server has said this deployment is NOT in Bank Privacy Mode', async () => {
    statusSays = { privacy: { bank: false }, demo: { open: true } }
    draw()
    await settle()
    expect(given[0].listen).toBe('on-device')
    expect(last().listen).toBe('cloud')
    expect(last().privacyMode).toBe(false)
  })

  it('is handed the kiosk\'s own guard and reader, as the demo is', async () => {
    draw()
    await settle()
    expect(typeof last().guard).toBe('function')
    expect(typeof last().understand).toBe('function')
  })
})

describe('what the customer confirms', () => {
  it('becomes the kiosk\'s real request, for the form that was filled in, with how it was given', async () => {
    startKiosk.mockReturnValue('AR-KIOSK1')
    draw()
    await settle()
    await act(async () => last().onConfirmed?.(result))
    expect(startKiosk).toHaveBeenCalledTimes(1)
    expect(startKiosk.mock.calls[0][0]).toMatchObject({ formId: 'txn-complaint', language: 'en', choice: 'voice-or-text', filled: result })
  })

  it('waits calmly while the server has not got it, then shows the reference once it has, and Done clears the form', async () => {
    startKiosk.mockReturnValue('AR-KIOSK1')
    requests = [filled]
    saving = 'saving'
    const onDone = vi.fn()
    const view = draw(onDone)
    await settle()
    await act(async () => last().onConfirmed?.(result))
    expect(screen.getByText(linesFor('en').kioskSending)).toBeTruthy()
    expect(view.container.textContent).not.toContain('AR-KIOSK1')

    confirmedIds = new Set(['AR-KIOSK1'])
    view.rerender(createElement(KioskFormFirst, { opened: { formId: 'txn-complaint', language: 'en' }, onDone }))
    await settle()
    expect(view.container.textContent).toContain('AR-KIOSK1')
    await act(async () => {
      screen.getByRole('button', { name: linesFor('en').kioskDone }).click()
    })
    expect(wipe).toHaveBeenCalledWith('AR-KIOSK1')
    expect(onDone).toHaveBeenCalledWith('en')
  })

  it('a form that could not be sent says so, keeps the answers, and offers Try again', async () => {
    startKiosk.mockReturnValue('AR-KIOSK1')
    requests = [filled]
    saving = 'waiting'
    draw()
    await settle()
    await act(async () => last().onConfirmed?.(result))
    expect(screen.getByText(linesFor('en').kioskNotSent)).toBeTruthy()
    await act(async () => {
      screen.getByRole('button', { name: linesFor('en').kioskTryAgain }).click()
    })
    expect(retrySave).toHaveBeenCalledTimes(1)
  })

  it('a form the kiosk has no request for says plainly that nothing was sent, never "sent"', async () => {
    startKiosk.mockReturnValue(undefined)
    draw()
    await settle()
    await act(async () => last().onConfirmed?.(result))
    expect(last().confirmedLine).toBe(linesFor('en').kioskNotSent)
  })
})

describe('what the screen is given for the form picked', () => {
  it('the complaint: its own form, with no made-up answers offered to a real customer', () => {
    const opened = openedFormFor('txn-complaint', undefined, 'pcm')
    expect(opened.formId).toBe('txn-complaint')
    expect(opened.language).toBe('pcm')
    expect(opened.initialForm).toBeTruthy()
  })

  it('a form handed over as it was read is kept as it is', () => {
    const handed = { id: 'upload-1' }
    expect(openedFormFor('upload-1', handed, 'en')).toMatchObject({ formId: 'upload-1', initialForm: handed })
  })

  it('the bank form the screen draws needs nothing; a form the kiosk does not hold falls back to it', () => {
    expect(openedFormFor('bank', undefined, 'en')).toEqual({ formId: 'bank', initialForm: undefined, language: 'en' })
    expect(openedFormFor('no-such-form', undefined, 'en')).toEqual({ formId: 'bank', language: 'en' })
    expect(openedFormFor(undefined, undefined, 'en').formId).toBe('bank')
  })
})

describe('listenWhere: unknown means on the device', () => {
  it('a signed-in tablet: on the device until the server says it is not in Bank Privacy Mode', () => {
    expect(listenWhere()).toBe('on-device')
    setServerPrivacy({ bank: true, demoOpen: false })
    expect(listenWhere()).toBe('on-device')
    setServerPrivacy({ bank: false, demoOpen: true })
    expect(listenWhere()).toBe('cloud')
  })

  it('the public demo (a guest) stays in the cloud, known or not', () => {
    setGuest(true)
    expect(listenWhere()).toBe('cloud')
    setServerPrivacy({ bank: false, demoOpen: true })
    expect(listenWhere()).toBe('cloud')
  })
})
