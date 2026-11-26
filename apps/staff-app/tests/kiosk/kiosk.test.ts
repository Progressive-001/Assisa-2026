// The branch kiosk: a customer on their own fills the form with Assisa. They chose the language and
// the form on the kiosk's screens, so the conversation starts at their name, speaking (typing is
// always there too); the bank's ID check happens at the desk afterwards, never in the conversation;
// who is attending to them is asked after they confirm, so the opening never names a staff member.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest } from '../../src/types'
import { WORKFLOW } from '../../src/data/workflow'
import { applyTurn } from '../../src/features/request/requestOps'
import { kioskStart, respond } from '../../src/features/assistant/agent'
import { isKioskPath } from '../../src/features/kiosk/kiosk'
import { speaking } from '../../src/features/language/lines'
import { checkChange, checkNew } from '../../server/requests'

function atKiosk(choice: 'voice-or-text' | 'text-touch' = 'text-touch', staff?: string, language?: 'pcm'): AssistedRequest {
  const blank: AssistedRequest = {
    id: 'AR-KIOSK', workflowId: 'txn-complaint', branch: 'Yaba Branch', staffName: 'T. Bello', createdAt: 1, status: 'draft', phase: 'greet', asking: null, chat: [],
    notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
    channel: 'kiosk', ...(staff && { assignedTo: staff }), ...(language && { language }),
  }
  return speaking(language, () => applyTurn(blank, kioskStart(choice, WORKFLOW)))
}
const said = (r: AssistedRequest) => r.chat.filter((m) => m.from === 'assistant').map((m) => m.text).join(' ')

describe('the kiosk conversation', () => {
  it('starts at the name, in three short lines: talk to me, the safety notice, then their name', () => {
    const r = atKiosk('voice-or-text', 'T. Bello')
    expect(r.phase).toBe('name')
    expect(r.notice?.choice).toBe('voice-or-text')
    // Three messages, not five: a visitor is here for an answer, not a preamble.
    expect(r.chat.filter((m) => m.from === 'assistant').map((m) => m.text)).toEqual([
      'Just talk to me, and I’ll fill in your form.',
      'Never tell me your PIN, password, OTP, BVN or NIN. The desk will check your ID.',
      'May I know your name, please?',
    ])
    expect(said(r)).not.toMatch(/Bello|next available/)
    expect(said(r)).not.toMatch(/I’m Assisa|digital assistant/)
  })

  it('every line of it is short enough to hear at a glance', () => {
    for (const line of kioskStart('voice-or-text', WORKFLOW, true).say) {
      expect(line.split(/\s+/).length).toBeLessThanOrEqual(16)
    }
  })

  it('what the opening used to say is on the screen instead: the typing hint, the microphone’s own label', () => {
    const r = atKiosk('voice-or-text')
    expect(said(r)).not.toMatch(/tap the microphone beside the typing box/)
    expect(said(r)).not.toMatch(/just type your answers/)
  })

  it('in Pidgin', () => {
    const pidgin = speaking('pcm', () => kioskStart('text-touch', WORKFLOW, true).say)
    expect(pidgin).toEqual([
      'Just talk to me, I go fill your form.',
      'No tell me your PIN, password, OTP, BVN or NIN at all. The staff for the desk go check your ID after.',
      'Please, wetin be your name?',
    ])
    expect(pidgin.join(' ')).not.toMatch(/\boya\b/i)
  })

  it('she never says who she is on this screen: the welcome did, and the form is beside her', () => {
    const start = kioskStart('voice-or-text', WORKFLOW, true).say.join(' ')
    expect(start).toMatch(/^Just talk to me, and I’ll fill in your form\./)
    expect(start).not.toMatch(/I’m Assisa/)
    expect(start).toMatch(/PIN, password, OTP, BVN or NIN/)
  })
  it('no identity step after the name: the ID is checked at the desk', () => {
    let r = atKiosk()
    r = applyTurn(r, respond(r, 'Ada Eze'))
    expect(r.phase).not.toBe('identity')
    expect(said(r)).not.toMatch(/confirm your details/)
    // Straight on down the form: the account number is the next box.
    expect(r.phase).toBe('ask')
    expect(r.asking?.key).toBe('accountNumber')
  })

  it('confirmed: her thanks, and the form is on its way to the staff (never “ready” before it is saved)', () => {
    const SAMPLE: Record<string, string> = { money: '20000', date: '2026-11-08', phone: '0803 123 4567', account: '0123456789', email: 'ada@example.com', address: '12 Allen Avenue, Ikeja, Lagos' }
    const values = Object.fromEntries(
      WORKFLOW.fields.map((f) => [f.key, { value: f.options?.[0] ?? SAMPLE[f.kind] ?? 'Ada Eze', source: 'customer' as const, at: 1, checked: true }]),
    )
    const r = { ...atKiosk(), phase: 'readback' as const, values }
    const turn = respond(r, 'Yes, that’s correct')
    expect(turn.phase).toBe('confirmed')
    expect(turn.say.join(' ')).toMatch(/Thank you for confirming, .+\. I’m sending your form to the staff now\./)
    expect(turn.say.join(' ')).not.toMatch(/ready/)
    expect(turn.say.join(' ')).not.toMatch(/reference/)
  })
})

describe('a kiosk form on the server', () => {
  const base = {
    id: 'AR-KIOSK1', workflowId: 'txn-complaint', branch: 'Yaba Branch', staffName: 'T. Bello', createdAt: 1, status: 'draft', phase: 'name', asking: null,
    chat: [{ id: 1, from: 'assistant', text: 'Hello', at: 1 }], notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0,
    confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k1', audit: [],
  }
  it('keeps where it came from and who it is for', () => {
    expect(checkNew({ ...base, channel: 'kiosk', assignedTo: 'T. Bello' }).ok).toBe(true)
    expect(checkNew({ ...base, channel: 'phone' }).ok).toBe(false)
  })
  it('where it came from can’t be changed afterwards', () => {
    expect(checkChange({ channel: 'kiosk' }).ok).toBe(false)
  })
})

describe('the kiosk’s address', () => {
  it('is …/kiosk', () => {
    expect(isKioskPath('/kiosk')).toBe(true)
    expect(isKioskPath('/app/kiosk/')).toBe(true)
    expect(isKioskPath('/try')).toBe(false)
  })
  it('…/kiosk/a and …/kiosk/b, the two designs’ old addresses, still open it', () => {
    expect(isKioskPath('/kiosk/a')).toBe(true)
    expect(isKioskPath('/kiosk/b/')).toBe(true)
    expect(isKioskPath('/app/kiosk/A')).toBe(true)
    expect(isKioskPath('/kiosk/c')).toBe(false)
  })
})
