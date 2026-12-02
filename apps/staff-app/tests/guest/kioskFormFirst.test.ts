// @vitest-environment jsdom
// The form screen on the signed-in branch kiosk (ui/screens/KioskFormFirst.tsx): mounted in the kiosk's own React
// tree, so that where the customer's voice is heard follows Bank Privacy Mode, and so that what the customer confirms
// becomes the kiosk's real request. The form screen, the store and the server's status are fakes: nothing is sent.
import { createElement, useEffect, useState } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COMPLAINT_FORM } from '../../src/data/complaintForm'
import { confirmedFromScreen, type ScreenResult } from '../../src/features/guest/formFirstEnd'
import { setGuest } from '../../src/features/guest/guest'
import { linesFor } from '../../src/features/language/lines'
import { setServerPrivacy } from '../../src/features/privacy/bankMode'
import type { AssistedRequest } from '../../src/types'

// What the form screen was given, each time it was drawn.
type Given = { listen?: string; privacyMode?: boolean; formId?: string; initialForm?: { id?: string }; confirmedLine?: string; understand?: unknown; guard?: unknown; onConfirmed?: (r: ScreenResult) => void; onExit?: () => void; onActivity?: (now?: { reading: boolean }) => void }
// The form screen holds what the customer said in its own state, and says when it is let go.
let screenLetGo = 0
const given: Given[] = []
vi.mock('../../../form-first/src/pages/TryPage', () => ({
  TryPage: (props: Given) => {
    given.push(props)
    const [said] = useState('PRIVATE 3019283746')
    useEffect(() => () => void (screenLetGo += 1), [])
    return createElement('p', { 'data-testid': 'screen' }, props.confirmedLine ?? said)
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
const patch = vi.fn()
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
    patch,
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
// Who is on duty, as the server says (/api/staff/branch): each call answers with the next reply.
let staffReplies: Array<() => Promise<unknown>> = []
const staffReply = (staff: string[] | 'fails') => async () => (staff === 'fails' ? { ok: false, status: 503, json: async () => ({}), headers: new Headers() } : { ok: true, status: 200, json: async () => ({ staff: staff.map((name) => ({ name })) }), headers: new Headers() })
const fakeFetch = vi.fn(async (url: string) => {
  if (String(url).includes('/api/staff/branch')) return (staffReplies.length > 1 ? staffReplies.shift()! : staffReplies[0] ?? staffReply([]))()
  return { ok: false, status: 503, json: async () => ({}), headers: new Headers() }
})
const draw = (onDone = vi.fn()) => render(createElement(KioskFormFirst, { opened: { formId: 'txn-complaint', initialForm: openedFormFor('txn-complaint', undefined, 'en').initialForm, language: 'en' }, onDone }))
const last = () => given[given.length - 1]

beforeEach(() => {
  given.length = 0
  statusSays = null
  requests = []
  confirmedIds = new Set()
  saving = 'saved'
  startKiosk.mockReset()
  patch.mockReset()
  screenLetGo = 0
  staffReplies = []
  fakeFetch.mockClear()
  wipe.mockReset()
  retrySave.mockReset()
  asked.mockReset()
  setGuest(false)
  setServerPrivacy(null)
  vi.stubGlobal('fetch', fakeFetch)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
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

  it("the public demo (a guest) is 'auto' (the cloud until its own device proves it can listen), known or not", () => {
    setGuest(true)
    expect(listenWhere()).toBe('auto')
    setServerPrivacy({ bank: false, demoOpen: true })
    expect(listenWhere()).toBe('auto')
    setServerPrivacy({ bank: true, demoOpen: true })
    expect(listenWhere()).toBe('auto')
  })

  it("the signed-in kiosk is never 'auto': the kiosk screen turns any 'auto' into on-device", async () => {
    setGuest(false)
    for (const bank of [true, false]) {
      setServerPrivacy({ bank, demoOpen: true })
      expect(listenWhere()).not.toBe('auto')
    }
    // Even with a guest marker that should not be there, the screen is given on-device, never 'auto' (which would
    // let the kiosk reach the cloud or Hugging Face).
    setGuest(true)
    draw()
    await settle()
    expect(given.length).toBeGreaterThan(0)
    for (const props of given) expect(props.listen).toBe('on-device')
  })
})

// ── Who is at the screen ──

const T = linesFor('en')
// One second at a time, each inside its own act: the card's countdown sets its next timer after it has drawn.
const advance = async (ms: number) => {
  for (let left = ms; left > 0; left -= 1000) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(Math.min(1000, left))
    })
  }
}
const asksIfThere = () => !!screen.queryByText(T.kioskAway)
const holder = () => screen.getByTestId('form-first-holder')

describe('the watch for a customer who walked away', () => {
  it('asks "Are you still there?" after a minute of nothing, hides the form behind it, and wipes it 30 seconds later', async () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    draw(onDone)
    await settle()
    await advance(59_000)
    expect(asksIfThere()).toBe(false)
    expect(holder().style.visibility).not.toBe('hidden')
    await advance(3_000)
    expect(asksIfThere()).toBe(true)
    expect(screen.getByRole('button', { name: T.kioskStillHere })).toBeTruthy()
    // Nothing private on show and nothing in it can be reached.
    expect(holder().style.visibility).toBe('hidden')
    expect(holder().hasAttribute('inert')).toBe(true)
    expect(onDone).not.toHaveBeenCalled()
    // 30 seconds counted from when it was asked.
    await advance(26_000)
    expect(onDone).not.toHaveBeenCalled()
    await advance(6_000)
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(onDone).toHaveBeenCalledWith('en')
  })

  it('the wipe takes the form out of the screen and out of memory: the form screen is let go, the welcome can come back', async () => {
    vi.useFakeTimers()
    // The kiosk's own parent: the form screen is replaced by the welcome when it is done.
    const Host = () => {
      const [open, setOpen] = useState(true)
      return open
        ? createElement(KioskFormFirst, { opened: { formId: 'txn-complaint', initialForm: openedFormFor('txn-complaint', undefined, 'en').initialForm, language: 'en' }, onDone: () => setOpen(false) })
        : createElement('p', { 'data-testid': 'welcome' }, 'welcome')
    }
    const view = render(createElement(Host))
    await settle()
    expect(view.container.textContent).toContain('PRIVATE 3019283746')
    await advance(61_000)
    expect(asksIfThere()).toBe(true)
    await advance(31_000)
    expect(screen.getByTestId('welcome')).toBeTruthy()
    expect(view.container.textContent).not.toContain('PRIVATE')
    expect(screenLetGo).toBeGreaterThan(0)
  })

  it('never wipes while a hands-free customer is talking: the form screen tells it, and the minute starts again each time', async () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    draw(onDone)
    await settle()
    for (let i = 0; i < 20; i++) {
      await advance(10_000)
      await act(async () => last().onActivity?.({ reading: false }))
    }
    expect(asksIfThere()).toBe(false)
    expect(onDone).not.toHaveBeenCalled()
    // They stop: a minute, then the question.
    await advance(61_000)
    expect(asksIfThere()).toBe(true)
  })

  it('a re-render of the kiosk (a new "done" each time, the store changing) neither restarts the minute nor stops the wipe', async () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    const props = () => ({ opened: { formId: 'txn-complaint', language: 'en' as const }, onDone: (l: 'en' | 'pcm') => onDone(l) })
    const view = draw(onDone)
    await settle()
    for (let i = 0; i < 3; i++) {
      await advance(20_500)
      requests = [{ ...blank(), version: i + 1 }]
      view.rerender(createElement(KioskFormFirst, props()))
    }
    expect(asksIfThere()).toBe(true)
    await advance(31_000)
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('the card\'s countdown is not starved by re-renders either', async () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    const view = draw(onDone)
    await settle()
    await advance(61_000)
    expect(asksIfThere()).toBe(true)
    for (let i = 0; i < 12; i++) {
      await advance(3_000)
      view.rerender(createElement(KioskFormFirst, { opened: { formId: 'txn-complaint', language: 'en' }, onDone: (l: 'en' | 'pcm') => onDone(l) }))
    }
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('a tap on "I\'m still here" brings the form back, and the minute starts again', async () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    draw(onDone)
    await settle()
    await advance(61_000)
    await act(async () => screen.getByRole('button', { name: T.kioskStillHere }).click())
    expect(asksIfThere()).toBe(false)
    expect(holder().style.visibility).not.toBe('hidden')
    expect(holder().hasAttribute('inert')).toBe(false)
    await advance(55_000)
    expect(asksIfThere()).toBe(false)
    await advance(10_000)
    expect(asksIfThere()).toBe(true)
    expect(onDone).not.toHaveBeenCalled()
  })

  it('speech heard while it is asked brings the form back', async () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    draw(onDone)
    await settle()
    await advance(61_000)
    expect(asksIfThere()).toBe(true)
    await act(async () => last().onActivity?.({ reading: false }))
    expect(asksIfThere()).toBe(false)
    await advance(60_000)
    expect(onDone).not.toHaveBeenCalled()
  })

  it('reading the read-back is slow and quiet: it gets as long as the conversation\'s does', async () => {
    vi.useFakeTimers()
    draw()
    await settle()
    await act(async () => last().onActivity?.({ reading: true }))
    await advance(170_000)
    expect(asksIfThere()).toBe(false)
    await advance(12_000)
    expect(asksIfThere()).toBe(true)
  })

  it('a confirmed form that is not sent yet is wiped from the kiosk, and its request with it, when nobody comes back for a long while', async () => {
    vi.useFakeTimers()
    startKiosk.mockReturnValue('AR-KIOSK1')
    requests = [filled]
    saving = 'waiting'
    const onDone = vi.fn()
    draw(onDone)
    await settle()
    await act(async () => last().onConfirmed?.(result))
    expect(screen.getByText(T.kioskNotSent)).toBeTruthy()
    await advance(7 * 60_000)
    expect(onDone).not.toHaveBeenCalled()
    await advance(90_000)
    expect(wipe).toHaveBeenCalledWith('AR-KIOSK1')
    expect(onDone).toHaveBeenCalledWith('en')
  })
})

// ── Who attends ──

const confirmedWith = async (staff: string[] | 'fails', then: Array<string[] | 'fails'> = []) => {
  startKiosk.mockReturnValue('AR-KIOSK1')
  requests = [filled]
  confirmedIds = new Set(['AR-KIOSK1'])
  staffReplies = [staffReply(staff), ...then.map(staffReply)]
  draw()
  await settle()
  await act(async () => last().onConfirmed?.(result))
  await settle()
}

describe('who attends to the customer, as on the kiosk\'s own conversation', () => {
  it('several staff on duty: the customer is asked, and the form goes to the one chosen', async () => {
    await confirmedWith(['Ngozi Eze', 'Tunde Bakare'])
    expect(startKiosk.mock.calls[0][0].staff).toBeUndefined()
    expect(screen.getByText(T.kioskStaff)).toBeTruthy()
    expect(screen.getByText(T.kioskAnyoneTitle)).toBeTruthy()
    // No reference yet: the question comes first.
    expect(screen.queryByText('AR-KIOSK1')).toBeNull()
    await act(async () => screen.getByRole('button', { name: /Tunde Bakare/ }).click())
    expect(patch).toHaveBeenCalledWith('AR-KIOSK1', { assignedTo: 'Tunde Bakare' }, expect.objectContaining({ actor: 'Kiosk', action: 'Chose who is attending' }))
    expect(screen.queryByText(T.kioskStaff)).toBeNull()
    expect(screen.getByText('AR-KIOSK1')).toBeTruthy()
  })

  it('"anyone available" leaves the form unassigned and goes on to the reference', async () => {
    await confirmedWith(['Ngozi Eze', 'Tunde Bakare'])
    await act(async () => screen.getByRole('button', { name: new RegExp(T.kioskAnyoneTitle) }).click())
    expect(patch).not.toHaveBeenCalled()
    expect(screen.getByText('AR-KIOSK1')).toBeTruthy()
  })

  it('one on duty, known at once: the form is made for them, and nobody is asked', async () => {
    await confirmedWith(['Ngozi Eze'])
    expect(startKiosk.mock.calls[0][0].staff).toBe('Ngozi Eze')
    expect(screen.queryByText(T.kioskStaff)).toBeNull()
    expect(screen.getByText('AR-KIOSK1')).toBeTruthy()
  })

  it('nobody on duty: left unassigned, nobody is asked, and the ending sends the customer to the desk', async () => {
    await confirmedWith([])
    expect(startKiosk.mock.calls[0][0].staff).toBeUndefined()
    expect(patch).not.toHaveBeenCalled()
    expect(screen.queryByText(T.kioskStaff)).toBeNull()
    expect(screen.getByText(T.kioskGoToDesk)).toBeTruthy()
  })

  it('the list failed, then is had when the customer says yes: the one on duty is put on the form afterwards', async () => {
    await confirmedWith('fails', [['Ngozi Eze']])
    expect(startKiosk.mock.calls[0][0].staff).toBeUndefined()
    expect(patch).toHaveBeenCalledWith('AR-KIOSK1', { assignedTo: 'Ngozi Eze' }, expect.objectContaining({ actor: 'Kiosk', action: 'Sent to the staff member on duty' }))
  })

  it('the list is late (it arrives after the customer said yes): the one on duty is put on the form when it does', async () => {
    startKiosk.mockReturnValue('AR-KIOSK1')
    requests = [filled]
    confirmedIds = new Set(['AR-KIOSK1'])
    let arrive: (v: unknown) => void = () => undefined
    staffReplies = [() => new Promise((resolve) => (arrive = resolve))]
    draw()
    await settle()
    await act(async () => last().onConfirmed?.(result))
    expect(patch).not.toHaveBeenCalled()
    await act(async () => arrive(await staffReply(['Ngozi Eze'])()))
    await settle()
    expect(patch).toHaveBeenCalledWith('AR-KIOSK1', { assignedTo: 'Ngozi Eze' }, expect.objectContaining({ action: 'Sent to the staff member on duty' }))
  })

  it('a late list is applied to the request whenever it arrives, on whatever screen the ending is showing', async () => {
    startKiosk.mockReturnValue('AR-KIOSK1')
    requests = [filled]
    // Not saved yet: the ending is on the "sending" screen, not the reference.
    confirmedIds = new Set()
    let arrive: (v: unknown) => void = () => undefined
    staffReplies = [() => new Promise((resolve) => (arrive = resolve))]
    draw()
    await settle()
    await act(async () => last().onConfirmed?.(result))
    await settle()
    expect(screen.queryByText('AR-KIOSK1')).toBeNull()
    await act(async () => arrive(await staffReply(['Ngozi Eze'])()))
    await settle()
    expect(patch).toHaveBeenCalledTimes(1)
    expect(patch).toHaveBeenCalledWith('AR-KIOSK1', { assignedTo: 'Ngozi Eze' }, expect.objectContaining({ action: 'Sent to the staff member on duty' }))
  })

  it('a customer who says yes late in the minute still gets the full minute to answer who attends', async () => {
    vi.useFakeTimers()
    startKiosk.mockReturnValue('AR-KIOSK1')
    requests = [filled]
    confirmedIds = new Set(['AR-KIOSK1'])
    staffReplies = [staffReply(['Ngozi Eze', 'Tunde Bakare'])]
    const onDone = vi.fn()
    draw(onDone)
    await settle()
    // 57 seconds of reading and a silent tablet, then yes.
    await advance(57_000)
    await act(async () => last().onConfirmed?.(result))
    await settle()
    expect(screen.getByText(T.kioskStaff)).toBeTruthy()
    // Not hidden within seconds of appearing, and not wiped.
    await advance(30_000)
    expect(screen.getByText(T.kioskStaff)).toBeTruthy()
    expect(asksIfThere()).toBe(false)
    await advance(28_000)
    expect(asksIfThere()).toBe(false)
    expect(screen.getByText(T.kioskStaff)).toBeTruthy()
    // Then the card, and the wipe 30 seconds later.
    await advance(5_000)
    expect(asksIfThere()).toBe(true)
    expect(onDone).not.toHaveBeenCalled()
    await advance(31_000)
    expect(onDone).toHaveBeenCalledWith('en')
  })

  it('asking who attends is watched like the form: walk away and it is hidden, then wiped', async () => {
    vi.useFakeTimers()
    startKiosk.mockReturnValue('AR-KIOSK1')
    requests = [filled]
    confirmedIds = new Set(['AR-KIOSK1'])
    staffReplies = [staffReply(['Ngozi Eze', 'Tunde Bakare'])]
    const onDone = vi.fn()
    draw(onDone)
    await settle()
    await act(async () => last().onConfirmed?.(result))
    await settle()
    await advance(61_000)
    expect(asksIfThere()).toBe(true)
    await advance(31_000)
    expect(wipe).toHaveBeenCalledWith('AR-KIOSK1')
    expect(onDone).toHaveBeenCalledWith('en')
  })
})
