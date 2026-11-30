// "The staff now have your form" is said, and a reference shown, only once the server has taken the
// confirmed form. Until then the kiosk waits calmly; if it can't be sent (offline, refused, or far
// too slow) it says so plainly, keeps the answers, and offers "Try again" and a staff member. It
// used to move on a few seconds after "yes" whatever the save had done, sending the customer to the
// desk with a reference the staff could not find (audit, 25 Nov 2026).
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import type { SaveStatus } from '../../src/app/store'
import { WORKFLOW } from '../../src/data/workflow'
import { respond } from '../../src/features/assistant/agent'
import { setGuest } from '../../src/features/guest/guest'
import { SEND_PATIENCE_MS, sentState } from '../../src/features/kiosk/sent'
import { speaking } from '../../src/features/language/lines'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'
import { confirmedOn } from '../../src/features/request/saved'
import type { AssistedRequest } from '../../src/types'
import { KioskSending, KioskUnsent } from '../../src/ui/molecules/KioskSend'

const status = (state: SaveStatus['state'], confirmed: string[] = []): Pick<SaveStatus, 'state' | 'confirmedIds'> => ({ state, confirmedIds: new Set(confirmed) })

describe('which forms the server has, as the customer confirmed them', () => {
  it('only one saved in its confirmed version counts', () => {
    const onServer = new Map<string, Record<string, unknown>>([
      ['AR-DRAFT', { version: 4, confirmedVersion: null }],
      ['AR-OLD', { version: 5, confirmedVersion: 4 }],
      ['AR-DONE', { version: 5, confirmedVersion: 5 }],
      ['AR-NONE', {}],
    ])
    expect([...confirmedOn(onServer)]).toEqual(['AR-DONE'])
    expect(confirmedOn(new Map()).size).toBe(0)
  })
})

describe('has the confirmed form reached the server?', () => {
  it('yes, once the server has its confirmed version', () => {
    expect(sentState('AR-1', status('saved', ['AR-1']))).toBe('sent')
  })
  it('not yet in the moment after “yes”: an earlier save says “saved”, but not of this', () => {
    expect(sentState('AR-1', status('saved'))).toBe('sending')
    expect(sentState('AR-1', status('saved', ['AR-OTHER']))).toBe('sending')
  })
  it('on its way: waiting calmly', () => {
    expect(sentState('AR-1', status('saving'))).toBe('sending')
    expect(sentState('AR-1', status('loading'))).toBe('sending')
  })
  it('the tablet is offline, or the server is down: not sent', () => {
    expect(sentState('AR-1', status('waiting'))).toBe('not-sent')
  })
  it('the server refused it: not sent', () => {
    expect(sentState('AR-1', status('refused'))).toBe('not-sent')
  })
  it('nothing is being saved at all: not sent', () => {
    expect(sentState('AR-1', status('off'))).toBe('not-sent')
  })
  it('far too slow: not sent either, so nobody waits for ever', () => {
    expect(sentState('AR-1', status('saving'), SEND_PATIENCE_MS - 1)).toBe('sending')
    expect(sentState('AR-1', status('saving'), SEND_PATIENCE_MS)).toBe('not-sent')
    expect(SEND_PATIENCE_MS).toBeGreaterThanOrEqual(8000)
  })
  it('sent stays sent, whatever happens to a later save or another form', () => {
    expect(sentState('AR-1', status('waiting', ['AR-1']))).toBe('sent')
    expect(sentState('AR-1', status('refused', ['AR-1']))).toBe('sent')
    expect(sentState('AR-1', status('saving', ['AR-1']), SEND_PATIENCE_MS * 2)).toBe('sent')
  })
})

describe('what Assisa says at the moment of “yes”', () => {
  const SAMPLE: Record<string, string> = { money: '20000', date: '2026-11-08', phone: '0803 123 4567', account: '0123456789', email: 'ada@example.com', address: '12 Allen Avenue, Ikeja, Lagos' }
  const values = Object.fromEntries(WORKFLOW.fields.map((f) => [f.key, { value: f.options?.[0] ?? SAMPLE[f.kind] ?? 'Ada Eze', source: 'customer' as const, at: 1, checked: true }]))
  const atReadback = (language?: 'pcm') =>
    ({ id: 'AR-KIOSK', workflowId: 'txn-complaint', branch: 'Yaba Branch', staffName: 'T. Bello', createdAt: 1, status: 'draft', phase: 'readback', asking: null, chat: [], notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values, version: 1, confirmedVersion: null, handoff: 'print', idempotencyKey: 'k', audit: [], channel: 'kiosk', ...(language && { language }) }) as AssistedRequest
  afterEach(() => setGuest(false))

  it('at a real kiosk: the form is being sent, not “ready” (nothing has been saved yet)', () => {
    const turn = respond(atReadback(), 'Yes, that’s correct')
    expect(turn.confirm).toBe(true)
    expect(turn.say.join(' ')).toMatch(/Thank you for confirming, .+\. I’m sending your form to the staff now\./)
    expect(turn.say.join(' ')).not.toMatch(/ready|reference|ticket/i)
    const pcm = speaking('pcm', () => respond(atReadback('pcm'), 'Yes, e correct'))
    expect(pcm.say.join(' ')).toBe(PCM.kioskConfirmed({ to: ', Ada', guest: false }))
    expect(pcm.say.join(' ')).not.toMatch(/don ready/)
  })
  it('in the demo, where nothing is sent anywhere: as before', () => {
    setGuest(true)
    expect(respond(atReadback(), 'Yes, that’s correct').say.join(' ')).toMatch(/Thank you for confirming, .+\. Your form is ready\./)
  })
})

describe('what the customer sees while it is sent, and if it can’t be', () => {
  it('sending: one calm line', () => {
    const html = renderToStaticMarkup(createElement(KioskSending, { lang: 'en' }))
    expect(html).toContain(EN.kioskSending)
    expect(html).toContain('role="status"')
    expect(html).not.toContain('<button')
  })
  it('not sent: said plainly, the answers are kept, and two ways on', () => {
    for (const [lang, T] of [['en', EN], ['pcm', PCM]] as const) {
      const html = renderToStaticMarkup(createElement(KioskUnsent, { lang, trying: false, onRetry: () => {}, onStaff: () => {} }))
      expect(html).toContain('role="alert"')
      expect(html).toContain(T.kioskNotSent)
      expect(html).toContain(T.kioskTryAgain)
      expect(html).toContain(T.kioskGetStaff)
      expect((html.match(/<button/g) ?? []).length).toBe(2)
    }
    expect(EN.kioskNotSent).toMatch(/could not be sent/)
    expect(EN.kioskNotSent).toMatch(/answers are (safe|kept)/)
  })
  it('never a dead end while it tries again: the staff member stays one tap away', () => {
    const html = renderToStaticMarkup(createElement(KioskUnsent, { lang: 'en', trying: true, onRetry: () => {}, onStaff: () => {} }))
    expect(html).toContain(EN.kioskTryingAgain)
    expect(html).toContain(EN.kioskGetStaff)
  })
  it.each([['English', EN], ['Pidgin', PCM]] as const)('%s: plain words, and never “AI”', (_name, T) => {
    for (const line of [T.kioskSending, T.kioskNotSent, T.kioskNotSentSaid, T.kioskTryAgain, T.kioskTryingAgain, T.kioskGetStaff, T.kioskHelpTitle, T.kioskHelpSub, T.kioskHelpBack]) {
      expect(line.trim().length).toBeGreaterThan(0)
      expect(line).not.toMatch(/\bAI\b|server|error|network/i)
    }
  })
})
