// @vitest-environment jsdom
// Screens of the form-first flow, drawn for real (jsdom): the situation picker, and the last screen's
// calm line that never flips. No network, no voice, nothing spent.
import { createElement, type ComponentProps } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StoreProvider } from '../../src/app/store/StoreProvider'
import { COMPLAINT_FORM } from '../../src/data/complaintForm'
import { confirmedFromScreen, type ScreenResult } from '../../src/features/guest/formFirstEnd'
import { setGuest, setGuestDemo } from '../../src/features/guest/guest'
import { linesFor } from '../../src/features/language/lines'
import type { AssistedRequest, CaseFile } from '../../src/types'
import DemoFormEnd from '../../src/ui/screens/DemoFormEnd'
import KioskB from '../../src/ui/screens/KioskB'

// React 19 only batches in `act` when told it is in a test.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

beforeEach(() => {
  Element.prototype.scrollTo = (() => undefined) as typeof Element.prototype.scrollTo
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ forms: [], mock: true }), headers: new Headers() })))
  window.print = () => undefined
  window.scrollTo = (() => undefined) as typeof window.scrollTo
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
  setGuest(false)
  setGuestDemo('')
  vi.unstubAllGlobals()
})

const store = (child: ReturnType<typeof createElement>) =>
  createElement(StoreProvider, { guest: true, kiosk: true } as ComponentProps<typeof StoreProvider>, child)

describe('choosing a situation is a question on its own', () => {
  it('shows the situations in the centre of the screen, with no form beside them', async () => {
    const { container } = render(store(createElement(KioskB, { demo: { onGetStarted: () => undefined }, onNext: () => undefined, onLeave: () => undefined, onOpenForm: () => undefined })))
    // The welcome: one tap on a pill starts it, in English.
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: linesFor('en').demoMoneyTitle }))
    })
    // The demo has one form, the complaint, so the money pill goes straight to "Which made-up situation?".
    const situations = await screen.findByLabelText(linesFor('en').demoPick)
    // Since the /try design (Dec 2026) the question is asked on the welcome's own screen: the words
    // change, the form goes on waiting below, and there is no conversation column yet.
    expect(situations.classList.contains('kp-pills')).toBe(true)
    expect(container.querySelector('.kd-peek .kp-shelf')).not.toBeNull()
    expect(container.querySelector('.kb-body')).toBeNull()
    expect(container.querySelector('.kp-chosen')?.textContent).toContain(linesFor('en').demoMoneyTitle)
    // The paper and its strip appear only once a situation is chosen.
    expect(container.querySelector('aside.kb-form')).toBeNull()
    expect(container.querySelector('.kb-form-page')).toBeNull()
    // The four made-up situations are the answer to the question, and the visitor's own words a fifth.
    expect(situations.querySelectorAll('button').length).toBeGreaterThanOrEqual(4)
  })
})

describe('the last screen keeps one line once it is final', () => {
  const T = linesFor('en')
  const blank = (): AssistedRequest => ({
    id: 'AR-FORM1',
    workflowId: 'txn-complaint',
    branch: 'Demo',
    staffName: 'Guest demo',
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
    idempotencyKey: 'form-key',
    audit: [],
  })
  const result: ScreenResult = {
    values: { customerName: 'MUSA BELLO', accountNumber: '3019283746', phone: '07062229090', 'complaintType:ATM debited, no cash': true, txnDate: '28112026', amount: '20000', description: 'The ATM did not give me cash' },
    correctedFieldIds: [],
    confirmedAt: '2026-12-02T09:30:00.000Z',
  }
  const request = confirmedFromScreen(blank(), COMPLAINT_FORM, result)
  const checking: CaseFile = { state: 'checking', checks: [], startedAt: 1 }
  const logged: CaseFile = { state: 'staff', checks: [], startedAt: 1, doneAt: 2, outcome: 'with-staff', ticket: 'CMP-SBX-000003', reason: 'The fraud team checks the sign-in and device' }
  const draw = (caseFile?: CaseFile) => store(createElement(DemoFormEnd, { request: { ...request, ...(caseFile ? { caseFile } : {}) }, lang: 'en', onDone: () => undefined }))

  it('says it is looking into it, then the final line, and never goes back', () => {
    const { rerender, container } = render(draw(checking))
    expect(container.textContent).toContain(T.kioskLooking)
    // One reference only: none while she is looking into it, so it never changes from one to another.
    expect(container.textContent).not.toContain('AR-FORM1')
    expect(container.textContent).not.toMatch(/AR-|CMP-/)
    rerender(draw(logged))
    const final = T.kioskAllSet({ ref: 'CMP-SBX-000003' })
    expect(container.textContent).toContain(final)
    expect(container.textContent).not.toContain(T.kioskLooking)
    expect(container.textContent).not.toContain('AR-FORM1')
    // The case is opened again (checking): what the customer reads does not flip back.
    rerender(draw(checking))
    expect(container.textContent).toContain(final)
    expect(container.textContent).not.toContain('looking into it')
    rerender(draw(undefined))
    expect(container.textContent).toContain(final)
  })
})
