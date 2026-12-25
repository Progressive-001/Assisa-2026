// "Try the demo" is the branch kiosk in demo mode: the situations it offers (said or tapped), no
// sign-in, nothing saved on the server, the visitor's turn as the bank's staff member, the kiosk's
// A/B counts left alone, and the feedback at the end. No network: fetch is stubbed throughout.
import { createElement, type ComponentProps, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useStore } from '../../src/app/store'
import { StoreProvider } from '../../src/app/store/StoreProvider'
import { decideCase, investigateOnServer } from '../../src/features/case/casesApi'
import { applyCase, applyDecision, startCase } from '../../src/features/case/caseOps'
import { unverifiedAtKiosk } from '../../src/features/case/caseRules'
import { GUEST_LIMITS, isGuestPath, setGuest, setGuestDemo } from '../../src/features/guest/guest'
import { answerFor, askedDetail, bankDone, bankNeed, demoFacts, demoLimits, demoStepOf, DEMO_STEPS, oneByOne, situationAt, situationChoices } from '../../src/features/guest/kioskDemo'
import { SCENARIOS } from '../../src/features/guest/scenarios'
import { newVisit, sendEvent } from '../../src/features/kiosk/measure'
import { pickSpoken } from '../../src/features/kiosk/spokenChoice'
import { deskIdentity } from '../../src/features/request/requestOps'
import { DEMO_APPROVER } from '../../src/features/case/caseRules'
import type { AssistedRequest, CaseFile } from '../../src/types'
import { DemoComplete } from '../../src/ui/organisms/DemoEnd'
import KioskDemo from '../../src/ui/screens/KioskDemo'

afterEach(() => {
  vi.unstubAllGlobals()
  setGuest(false)
  setGuestDemo('')
})

let n = 0
/** A complaint confirmed at the kiosk by a demo visitor (made-up details), its ID not checked yet. */
function atKiosk(over: Partial<AssistedRequest> = {}): AssistedRequest {
  n += 1
  const at = Date.now()
  const v = (value: string) => ({ value, source: 'customer' as const, at })
  return {
    id: `AR-DEMO${n}`,
    workflowId: 'txn-complaint',
    branch: 'Demo',
    staffName: 'Guest demo',
    createdAt: at,
    status: 'draft',
    phase: 'confirmed',
    asking: null,
    chat: [{ id: 1, from: 'customer', text: 'My name is Kehinde Ogundeyi', at }, { id: 2, from: 'assistant', text: 'Thank you for confirming.', at }],
    notice: { choice: 'text-touch', at },
    identity: { state: 'not-checked' },
    narrative: '',
    quarantined: 0,
    values: { customerName: v('Kehinde Ogundeyi'), complaintType: v('Transfer not received'), amount: v('250000'), accountNumber: v('0123456789') },
    version: 3,
    confirmedVersion: 3,
    handoff: 'print',
    channel: 'kiosk',
    idempotencyKey: `demo-key-${n}`,
    audit: [],
    ...over,
  }
}

const waiting: CaseFile = { state: 'approval', checks: [], startedAt: 1, outcome: 'refund-ready', ticket: 'CMP-SBX-000001', action: { kind: 'refund', amount: 250000, byAssisa: false }, txn: { id: 't1', amount: 250000, at: 1, channel: 'Mobile app' } }
const alone: CaseFile = { state: 'done', checks: [], startedAt: 1, doneAt: 2, outcome: 'refunded', ticket: 'CMP-SBX-000002', action: { kind: 'reverse-duplicate', amount: 18500, byAssisa: true, ref: 'RFD-SBX-000001', at: 2 } }

describe('the situation choice', () => {
  it('offers the four made-up situations, then “Use my own words”, in English and Pidgin', () => {
    expect(situationChoices('en').map((c) => c.label)).toEqual(['My transfer didn’t arrive', 'I was charged twice', 'The ATM didn’t give me cash', 'Money I don’t recognise', 'Use my own words'])
    expect(situationChoices('pcm').map((c) => c.label)).toEqual(['My transfer no reach', 'Dem charge me two times', 'ATM no give me money', 'Money comot for my account', 'Make I talk am my own way'])
    expect(situationAt(2)?.id).toBe('atm')
    expect(situationAt(4)).toBeNull()
  })
  it('can be said instead of tapped', () => {
    const en = situationChoices('en')
    expect(pickSpoken('the ATM one please', en)).toBe(2)
    expect(pickSpoken('they charged me twice', en)).toBe(1)
    expect(pickSpoken('my transfer', en)).toBe(0)
    expect(pickSpoken('I will use my own words', en)).toBe(4)
    expect(pickSpoken('the last one', en)).toBe(4)
    expect(pickSpoken('money comot for my account', situationChoices('pcm'))).toBe(3)
  })
  it('the detail Assisa asks for is one tap: the name as a sentence, the rest as they are', () => {
    const s = SCENARIOS[0]
    const asking = (key: string) => ({ ...atKiosk({ phase: 'ask' }), asking: { key, mode: 'ask' } }) as AssistedRequest
    expect(askedDetail(atKiosk({ phase: 'name' }), s)?.label).toBe('Name')
    expect(answerFor(askedDetail(atKiosk({ phase: 'name' }), s)!)).toBe('My name is Kehinde Ogundeyi')
    expect(askedDetail(asking('phone'), s)?.value).toBe('0803 123 4567')
    // The amount and the day are made up with the situation too, for when she asks them.
    expect(askedDetail(asking('amount'), s)?.value).toBe('₦250,000')
    expect(askedDetail(asking('channel'), s)).toBeUndefined()
    // Read aloud digit by digit.
    expect(oneByOne('0123 456')).toBe('0 1 2 3 4 5 6')
  })
})

describe('demo mode', () => {
  it('lives at …/try and needs no sign-in: the guest is there from the start, on the kiosk welcome', () => {
    expect(isGuestPath('/try')).toBe(true)
    const Probe = (): ReactNode => createElement('b', null, useStore().session?.name ?? 'nobody')
    const demo = (child: ReactNode) => renderToStaticMarkup(createElement(StoreProvider, { guest: true, kiosk: true } as ComponentProps<typeof StoreProvider>, child))
    expect(demo(createElement(Probe))).toBe('<b>Guest demo</b>')
    const html = demo(createElement(KioskDemo))
    // The /try welcome has no Start button: a pill for each choice, in the language on screen (English
    // first); the languages are a small switch, with the one on screen marked.
    expect(html).not.toContain('kb-start')
    expect(html).not.toContain('Start in English')
    expect(html).toContain('What did you come for?')
    expect(html).toContain('A money problem')
    expect(html).not.toContain('Make we start for Pidgin')
    expect(html).toMatch(/<button[^>]*lang="en"[^>]*class="kb-lang is-on"[^>]*aria-pressed="true"[^>]*>English<\/button>/)
    expect(html).toMatch(/<button[^>]*lang="pcm"[^>]*class="kb-lang"[^>]*aria-pressed="false"[^>]*>Pidgin<\/button>/)
    expect(html).toContain('Use made-up details only')
    expect(html).not.toMatch(/Sign in|Start the kiosk|Password/)
    expect(html).not.toMatch(/\bAI\b/)
  })

  it('saves nothing on the server: the case goes through the guest route, the whole request in the body', async () => {
    const calls: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) })
      return new Response(JSON.stringify(url.endsWith('/investigate') ? { steps: [waiting] } : { ok: true, caseFile: { ...waiting, state: 'done' }, audit: { at: 3, actor: DEMO_APPROVER, action: 'Approved the refund' } }), { status: 200 })
    })
    setGuest(true)
    const r = atKiosk()
    await investigateOnServer(null, r)
    await decideCase(null, { ...r, caseFile: waiting, identity: { state: 'verified' } }, 'approve')
    expect(calls.map((c) => c.url)).toEqual(['/api/cases/investigate', `/api/cases/${r.id}/approve`])
    for (const c of calls) {
      expect(c.headers['X-Assisa-Guest']).toBe('1')
      expect(c.headers['X-Assisa-Staff-Id']).toBeUndefined()
      expect((c.body.request as AssistedRequest).values.customerName.value).toBe('Kehinde Ogundeyi')
    }
    expect(calls.some((c) => c.url.startsWith('/api/requests'))).toBe(false)
  })
})

describe('the bank’s side (the visitor plays the staff member)', () => {
  it('opens once Assisa has finished: a refund to approve, her case, or the form to print', () => {
    expect(bankNeed(atKiosk({ phase: 'readback' }))).toBeUndefined()
    expect(bankNeed(atKiosk({ caseFile: { state: 'checking', checks: [], startedAt: 1 } }))).toBeUndefined()
    expect(bankNeed(atKiosk({ caseFile: waiting }))).toBe('approve')
    expect(bankNeed(atKiosk({ caseFile: alone }))).toBe('case')
    // Not a complaint she looks into (no amount): the form, to print.
    expect(bankNeed(atKiosk({ values: {} }))).toBe('form')
  })

  it('approve path: the ID first, then the refund; the customer is told the outcome', () => {
    let r = atKiosk()
    r = startCase(r)
    r = applyCase(r, waiting)
    // Before the ID check, the customer hears only that the desk needs their ID.
    expect(unverifiedAtKiosk(r)).toBe(true)
    expect(r.chat.at(-1)?.text).toMatch(/please show your ID at the desk\.$/)
    expect(bankDone(r)).toBe(false)
    // "Verified (example)": checked at the desk, as the demo's staff member.
    r = deskIdentity(r, 'verified', DEMO_APPROVER, 'IDV-mock-1')
    expect(unverifiedAtKiosk(r)).toBe(false)
    expect(r.audit.at(-1)).toMatchObject({ actor: DEMO_APPROVER, action: 'Checked the ID at the desk' })
    expect(bankDone(r)).toBe(false)
    // Approved through the guest route (the server's answer, merged).
    r = applyDecision(r, { ...waiting, state: 'done', outcome: 'refunded', action: { ...waiting.action!, approvedBy: DEMO_APPROVER } }, [{ at: 3, actor: DEMO_APPROVER, action: 'Approved the refund' }])
    expect(bankDone(r)).toBe(true)
  })

  it('logged for the bank to look into, nothing needing the ID: no desk, so the staff side has nothing to wait for', () => {
    const logged: CaseFile = { state: 'staff', checks: [], startedAt: 1, doneAt: 2, outcome: 'with-staff', ticket: 'CMP-SBX-000003', reason: 'The fraud team checks the sign-in and device' }
    let r = atKiosk()
    r = startCase(r)
    r = applyCase(r, logged)
    expect(r.chat.at(-1)?.text).toMatch(/^You can go now/)
    expect(r.chat.at(-1)?.text).not.toMatch(/desk/)
    expect(bankDone(r)).toBe(true)
    // A blocked card does need it.
    expect(bankDone(applyCase(startCase(atKiosk()), alone))).toBe(false)
  })
})

describe('the kiosk’s A/B counts', () => {
  it('never count the demo', () => {
    const fetch = vi.fn(async () => new Response('{}'))
    vi.stubGlobal('fetch', fetch)
    setGuest(true)
    sendEvent({ kind: 'start', visit: 'visit-12345678', design: 'B' })
    newVisit('B').end('finished')
    expect(fetch).not.toHaveBeenCalled()
    // At a real kiosk, they are sent.
    setGuest(false)
    sendEvent({ kind: 'start', visit: 'visit-12345678', design: 'B' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})

describe('the end', () => {
  it('counts the steps the demo reaches: hello, explain, check, done', () => {
    expect(DEMO_STEPS).toEqual(['hello', 'explain', 'check', 'done'])
    expect(['name', 'story', 'ask', 'readback', 'confirmed'].map((p) => demoStepOf(p as AssistedRequest['phase']))).toEqual([0, 1, 1, 2, 3])
  })

  it('keeps the guest allowance on screen: answers left, and no clock running at them', () => {
    const r = atKiosk({ phase: 'story' })
    const started = r.chat[0].at
    // Answers are what the demo spends, so answers are what it counts.
    expect(demoLimits(r, started + 60_000)).toMatchObject({ sent: 1, messagesLeft: GUEST_LIMITS.messages - 1, out: false })
    // Six minutes in — longer than the old five-minute wall — and still going.
    expect(demoLimits(r, started + 6 * 60_000).out).toBe(false)
    // A tab untouched for longer than the idle window is the only thing time takes away.
    expect(demoLimits(r, started + (GUEST_LIMITS.idleMinutes + 1) * 60_000)).toMatchObject({ msLeft: 0, out: true })
    expect(demoFacts(r, SCENARIOS[0], 'pcm', started).situation).toBe('My transfer didn’t arrive (kiosk, in Pidgin)')
  })

  it('asks the feedback question first (step 1 of 2), then the result with the ticket big', () => {
    const r = atKiosk({ caseFile: { ...alone } })
    const props = { request: r, finished: true, caseFile: r.caseFile, details: 4, messages: 9, taken: 120_000, played: true, feedback: createElement('p', null, 'Did Assisa understand you and fill in the form?'), onStart: () => {}, onClose: () => {} }
    const ask = renderToStaticMarkup(createElement(DemoComplete, { ...props, feedbackSent: false }))
    expect(ask).toContain('Step 1 of 2')
    expect(ask).toContain('Did Assisa understand you')
    expect(ask).toContain('Skip to your result')
    const result = renderToStaticMarkup(createElement(DemoComplete, { ...props, feedbackSent: true }))
    expect(result).toContain('Your ticket')
    expect(result).toContain('CMP-SBX-000002')
    expect(result).toContain('from the staff side')
    expect(result).toContain('Get started with Assisa')
    // Short: no step label, no list of everything filled in, no row of boxes, a few links only.
    expect(result).not.toContain('Step 2 of 2')
    expect(result).not.toContain('From your own words')
    expect(result).not.toContain('ge-stats')
    expect(result.match(/class="link"/g)?.length ?? 0).toBeLessThanOrEqual(2)
  })
})
