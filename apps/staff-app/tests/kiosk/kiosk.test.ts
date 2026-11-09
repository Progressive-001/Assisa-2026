// The branch kiosk: a customer on their own fills the form with Assisa. They chose the form, the
// staff member and speak or type on the kiosk's screens, so the conversation starts at their name;
// the bank's ID check happens at the desk afterwards, never in the conversation; it ends by pointing
// to the reference on the screen.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest } from '../../src/types'
import { WORKFLOW } from '../../src/data/workflow'
import { applyTurn } from '../../src/features/request/requestOps'
import { kioskStart, respond } from '../../src/features/assistant/agent'
import { isKioskPath, kioskDesignOf } from '../../src/features/kiosk/kiosk'
import { speaking } from '../../src/features/language/lines'
import { checkChange, checkNew } from '../../server/requests'

function atKiosk(choice: 'voice-or-text' | 'text-touch' = 'text-touch', staff?: string, language?: 'pcm'): AssistedRequest {
  const blank: AssistedRequest = {
    id: 'AR-KIOSK', workflowId: 'txn-complaint', branch: 'Yaba Branch', staffName: 'T. Bello', createdAt: 1, status: 'draft', phase: 'greet', asking: null, chat: [],
    notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
    channel: 'kiosk', ...(staff && { assignedTo: staff }), ...(language && { language }),
  }
  return speaking(language, () => applyTurn(blank, kioskStart(choice, WORKFLOW, staff)))
}
const said = (r: AssistedRequest) => r.chat.filter((m) => m.from === 'assistant').map((m) => m.text).join(' ')

describe('the kiosk conversation', () => {
  it('starts at the name: Assisa greets them, names the form and the staff member, gives the safety notice', () => {
    const r = atKiosk('voice-or-text', 'T. Bello')
    expect(r.phase).toBe('name')
    expect(r.notice?.choice).toBe('voice-or-text')
    expect(said(r)).toContain('I’ll help you fill in your transaction complaint form for T. Bello.')
    expect(said(r)).toMatch(/PIN, password, OTP, BVN or NIN/)
    expect(said(r)).toMatch(/your name/i)
  })

  it('"Anyone available": the next available staff member', () => {
    expect(said(atKiosk())).toContain('for the next available staff member')
  })

  it('in Pidgin', () => {
    expect(said(atKiosk('text-touch', 'T. Bello', 'pcm'))).toContain('I go help you fill your transaction complaint form for T. Bello.')
  })

  it('Design B: she already said who she is at the welcome, so she doesn’t again', () => {
    const start = kioskStart('text-touch', WORKFLOW, 'T. Bello', true).say.join(' ')
    expect(start).toMatch(/^Alright\. I’ll help you fill in your transaction complaint form for T\. Bello\./)
    expect(start).not.toMatch(/I’m Assisa/)
    expect(start).toMatch(/PIN, password, OTP, BVN or NIN/)
    const pidgin = speaking('pcm', () => kioskStart('text-touch', WORKFLOW, undefined, true).say.join(' '))
    expect(pidgin).toMatch(/^Okay\. I go help you fill your transaction complaint form for the next staff wey free\./)
    expect(pidgin).not.toMatch(/oya/i)
  })

  it('no identity step after the name: the ID is checked at the desk', () => {
    let r = atKiosk()
    r = applyTurn(r, respond(r, 'Ada Eze'))
    expect(r.phase).not.toBe('identity')
    expect(said(r)).not.toMatch(/confirm your details/)
    expect(r.phase).toBe('story')
  })

  it('ends by pointing to the reference on the screen, to take to the desk with their ID', () => {
    const SAMPLE: Record<string, string> = { money: '20000', date: '2026-11-08', phone: '0803 123 4567', account: '0123456789', email: 'ada@example.com', address: '12 Allen Avenue, Ikeja, Lagos' }
    const values = Object.fromEntries(
      WORKFLOW.fields.map((f) => [f.key, { value: f.options?.[0] ?? SAMPLE[f.kind] ?? 'Ada Eze', source: 'customer' as const, at: 1, checked: true }]),
    )
    const r = { ...atKiosk(), phase: 'readback' as const, values }
    const turn = respond(r, 'Yes, that’s correct')
    expect(turn.phase).toBe('confirmed')
    expect(turn.say.join(' ')).toMatch(/reference number is on the screen.*desk with your ID/)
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
    // …/kiosk/a and …/kiosk/b: one design only, for trying them out.
    expect(isKioskPath('/kiosk/a')).toBe(true)
    expect(kioskDesignOf('/kiosk/b/')).toBe('B')
    expect(kioskDesignOf('/kiosk')).toBeUndefined()
  })
})
