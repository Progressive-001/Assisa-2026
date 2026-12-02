// @vitest-environment jsdom
// The ending of a form filled in on the form screen: "Demo complete", and the feedback the old demo
// asked for. What goes with the feedback is counts and the situation chosen, never a word the visitor
// said or typed, and never a value from a box. No network (a stand-in answers), nothing spent.
import { createElement, type ComponentProps } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StoreProvider } from '../../src/app/store/StoreProvider'
import { COMPLAINT_FORM } from '../../src/data/complaintForm'
import type { DemoFacts } from '../../src/features/guest/feedback'
import { confirmedFromScreen, formFirstFacts, type ScreenResult } from '../../src/features/guest/formFirstEnd'
import { setGuest, setGuestDemo } from '../../src/features/guest/guest'
import { linesFor } from '../../src/features/language/lines'
import type { AssistedRequest, CaseFile } from '../../src/types'
import DemoFormEnd from '../../src/ui/screens/DemoFormEnd'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const SAID = ['Zainab Okonkwo', '07012345678', '3019283746', 'The ATM did not give me cash', 'zainab@example.com']
const result: ScreenResult = {
  values: {
    customerName: SAID[0],
    phone: SAID[1],
    accountNumber: SAID[2],
    'complaintType:ATM debited, no cash': true,
    txnDate: '28112026',
    amount: '20000',
    description: SAID[3],
    email: SAID[4],
  },
  answers: 9,
  correctedFieldIds: [],
  confirmedAt: '2026-12-02T09:30:00.000Z',
}

describe('the facts that go with the feedback', () => {
  const facts = formFirstFacts({ result, situation: 'ATM took my money', startedAt: 1_000_000, endedAt: 1_000_000 + 187_400 })

  it('are how it ended, the boxes filled, the answers given, the seconds on the form and the situation', () => {
    expect(facts).toEqual({ ended: 'finished', details: 8, messages: 9, seconds: 187, situation: 'ATM took my money' })
  })

  it('carry no value from any box, and nothing the visitor said or typed', () => {
    expect(Object.keys(facts).sort()).toEqual(['details', 'ended', 'messages', 'seconds', 'situation'])
    const text = JSON.stringify(facts)
    for (const said of SAID) expect(text).not.toContain(said)
    for (const value of Object.values(result.values)) if (typeof value === 'string') expect(text).not.toContain(value)
  })

  it('count a box left empty as not filled, and a missing count as none', () => {
    const sparse = formFirstFacts({ result: { values: { a: '', b: '   ', c: true, d: 'x' } }, situation: 'Own words', startedAt: 0, endedAt: 500 })
    expect(sparse).toMatchObject({ details: 2, messages: 0, seconds: 1, situation: 'Own words' })
  })

  it('end early when the form never reached a yes, and are never negative or too long', () => {
    const early = formFirstFacts({ situation: 'x'.repeat(200), startedAt: 5_000, endedAt: 1_000 })
    expect(early).toEqual({ ended: 'early', details: 0, messages: 0, seconds: 0, situation: 'x'.repeat(80) })
  })
})

describe('the last screen of a form: Demo complete, and Give feedback', () => {
  const T = linesFor('en')
  const blank = (): AssistedRequest => ({
    id: 'AR-FORM9', workflowId: 'txn-complaint', branch: 'Demo', staffName: 'Guest demo', createdAt: 1_000, status: 'draft', phase: 'greet', asking: null, chat: [], notice: null,
    identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'print', channel: 'kiosk', idempotencyKey: 'k9', audit: [],
  })
  const logged: CaseFile = { state: 'staff', checks: [], startedAt: 1, doneAt: 2, outcome: 'with-staff', ticket: 'CMP-SBX-000003', reason: 'The fraud team checks the sign-in and device' }
  // Assisa has finished looking into it: the reference is on screen (the feedback waits for that).
  const request = { ...confirmedFromScreen(blank(), COMPLAINT_FORM, result), caseFile: logged }
  const facts: DemoFacts = formFirstFacts({ result, situation: 'ATM took my money', startedAt: 0, endedAt: 120_000 })
  const posted: Array<{ url: string; body: Record<string, unknown> }> = []
  const done = vi.fn()

  beforeEach(() => {
    posted.length = 0
    done.mockReset()
    Element.prototype.scrollTo = (() => undefined) as typeof Element.prototype.scrollTo
    window.scrollTo = (() => undefined) as typeof window.scrollTo
    window.print = () => undefined
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      posted.push({ url, body: init?.body ? JSON.parse(String(init.body)) : {} })
      return { ok: true, status: 200, json: async () => ({ ok: true }), headers: new Headers() }
    }))
    window.matchMedia = ((query: string) => ({
      matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, onchange: null, dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia
  })
  afterEach(() => {
    cleanup()
    setGuest(false)
    setGuestDemo('')
    vi.unstubAllGlobals()
  })

  const draw = (withFacts = true) =>
    createElement(StoreProvider, { guest: true, kiosk: true } as ComponentProps<typeof StoreProvider>, createElement(DemoFormEnd, { request, lang: 'en', facts: withFacts ? facts : undefined, onDone: done }))

  it('says the demo is complete and offers the feedback, with Done where it was', () => {
    render(draw())
    expect(screen.getByText('Demo complete')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Give feedback' })).toBeTruthy()
    expect(screen.getByRole('button', { name: T.kioskDone })).toBeTruthy()
    expect(screen.getByRole('button', { name: T.demoPrintCopy })).toBeTruthy()
  })

  it('asks nothing when it has no facts to send', () => {
    render(draw(false))
    expect(screen.queryByRole('button', { name: 'Give feedback' })).toBeNull()
  })

  it('opens the three questions, an optional note and email, and sends only the answers and the facts', async () => {
    render(draw())
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Give feedback' }))
    })
    expect(screen.getByRole('dialog', { name: 'Your feedback' })).toBeTruthy()
    // The first question is on its own; answering it opens the rest.
    expect(screen.getByText('Did Assisa understand you and fill in the form?')).toBeTruthy()
    expect(screen.queryByText('Would this help customers at a bank?')).toBeNull()
    await act(async () => {
      fireEvent.click(screen.getByRole('radio', { name: 'Partly' }))
    })
    expect(screen.getByText('Would this help customers at a bank?')).toBeTruthy()
    expect(screen.getByText('Which describes you best?')).toBeTruthy()
    expect(screen.getByPlaceholderText('Anything you noticed helps us.')).toBeTruthy()
    expect(screen.getByPlaceholderText('you@example.com')).toBeTruthy()
    const picks = screen.getAllByRole('radio')
    await act(async () => {
      fireEvent.click(picks.find((el) => el.textContent === 'Maybe')!)
      fireEvent.click(picks.find((el) => el.textContent === 'I’m a bank customer')!)
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }))
    })
    await waitFor(() => expect(posted.some((p) => p.url === '/api/feedback')).toBe(true))
    const sent = posted.find((p) => p.url === '/api/feedback')!
    expect(sent.body).toMatchObject({ worked: 'partly', helps: 'maybe', who: 'customer', note: '', email: '' })
    expect(sent.body.demo).toMatchObject({ ended: 'finished', details: 8, messages: 9, seconds: 120, situation: 'ATM took my money' })
    // Nothing from the form: no box's value, anywhere in what left the screen.
    const everything = JSON.stringify(posted)
    for (const said of SAID) expect(everything).not.toContain(said)
    // Thank you, and Done: the dialog's, and the screen's own.
    expect(await screen.findByText('Thank you for your feedback.')).toBeTruthy()
    await act(async () => {
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Done' }))
    })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Give feedback' })).toBeNull()
    expect(screen.getByText(/Thank you/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: T.kioskDone }))
    expect(done).toHaveBeenCalledTimes(1)
  })

  describe('the feedback opens by itself, once', () => {
    beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }))
    afterEach(() => vi.useRealTimers())
    const tick = async (ms: number) => {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(ms)
      })
    }

    it('about two seconds after the ending shows, so the reference is seen first, with why it matters and a Skip', async () => {
      render(draw())
      await tick(1500)
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(screen.getByText('Demo complete')).toBeTruthy()
      await tick(600)
      const dialog = screen.getByRole('dialog', { name: 'Your feedback' })
      expect(within(dialog).getByText('Your feedback really matters. It helps us make Assisa better for everyone.')).toBeTruthy()
      expect(within(dialog).getByRole('button', { name: 'Skip' })).toBeTruthy()
    })

    it('Skip closes it, and it does not open by itself again; the Give feedback button stays', async () => {
      render(draw())
      await tick(2100)
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
      })
      expect(screen.queryByRole('dialog')).toBeNull()
      await tick(10_000)
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(screen.getByRole('button', { name: 'Give feedback' })).toBeTruthy()
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Give feedback' }))
      })
      expect(screen.getByRole('dialog', { name: 'Your feedback' })).toBeTruthy()
    })

    it('waits for the reference: not while Assisa is still looking into it, then about two seconds after it shows', async () => {
      const checking: CaseFile = { state: 'checking', checks: [], startedAt: 1 }
      const drawn = (caseFile: CaseFile) =>
        createElement(StoreProvider, { guest: true, kiosk: true } as ComponentProps<typeof StoreProvider>, createElement(DemoFormEnd, { request: { ...request, caseFile }, lang: 'en', facts, onDone: done }))
      const { rerender } = render(drawn(checking))
      await tick(8000)
      expect(screen.queryByRole('dialog')).toBeNull()
      rerender(drawn(logged))
      await tick(1500)
      expect(screen.queryByRole('dialog')).toBeNull()
      await tick(600)
      expect(screen.getByRole('dialog', { name: 'Your feedback' })).toBeTruthy()
    })

    it('opens with the heading focused (not ×), and Skip gives focus back to what had it', async () => {
      render(draw())
      const done = screen.getByRole('button', { name: T.kioskDone })
      done.focus()
      await tick(2100)
      const dialog = screen.getByRole('dialog', { name: 'Your feedback' })
      expect(document.activeElement).toBe(within(dialog).getByRole('heading', { name: 'How was Assisa for you?' }))
      await act(async () => {
        fireEvent.click(within(dialog).getByRole('button', { name: 'Skip' }))
      })
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(document.activeElement).toBe(done)
    })

    it('× and Escape give focus back too', async () => {
      render(draw())
      const more = screen.getByRole('button', { name: 'Give feedback' })
      more.focus()
      await act(async () => {
        fireEvent.click(more)
      })
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Close' }))
      })
      expect(document.activeElement).toBe(more)
      await act(async () => {
        fireEvent.click(more)
      })
      expect(screen.getByRole('dialog', { name: 'Your feedback' })).toBeTruthy()
      await act(async () => {
        fireEvent.keyDown(window, { key: 'Escape' })
      })
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(document.activeElement).toBe(more)
    })

    it('does not open at all with no facts to send', async () => {
      render(draw(false))
      await tick(5000)
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('in Pidgin: the line, and Demo complete, are in Pidgin', async () => {
      render(createElement(StoreProvider, { guest: true, kiosk: true } as ComponentProps<typeof StoreProvider>, createElement(DemoFormEnd, { request, lang: 'pcm', facts, onDone: done })))
      expect(screen.getByText('Demo don finish')).toBeTruthy()
      await tick(2100)
      expect(screen.getByText('Your feedback matter well well. E dey help us make Assisa better for everybody.')).toBeTruthy()
    })
  })
})

