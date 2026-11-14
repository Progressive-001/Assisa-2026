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
  it('starts at the name: Assisa greets them, names the form (never a staff member), gives the safety notice', () => {
    const r = atKiosk('voice-or-text', 'T. Bello')
    expect(r.phase).toBe('name')
    expect(r.notice?.choice).toBe('voice-or-text')
    expect(said(r)).toContain('I’ll help you fill in your transaction complaint form.')
    expect(said(r)).not.toMatch(/Bello|next available/)
    expect(said(r)).toMatch(/PIN, password, OTP, BVN or NIN/)
    expect(said(r)).toMatch(/your name/i)
  })

  it('speaking: she says once that they can type instead', () => {
    expect(said(atKiosk('voice-or-text'))).toContain('If you’d rather not speak out loud, just type your answers.')
    // Typing only (the tablet can't listen): nothing about speaking out loud.
    expect(said(atKiosk('text-touch'))).not.toMatch(/out loud/)
    expect(said(atKiosk('voice-or-text', undefined, 'pcm'))).toContain('If you no wan talk am loud, please just type your answers.')
  })

  it('in Pidgin', () => {
    expect(said(atKiosk('text-touch', 'T. Bello', 'pcm'))).toContain('I go help you fill your transaction complaint form.')
  })

  it('she already said who she is on the screens, so she doesn’t again', () => {
    const start = kioskStart('voice-or-text', WORKFLOW, true).say.join(' ')
    expect(start).toMatch(/^Let’s fill in your transaction complaint form together\. Alright, just talk to me\./)
    expect(start).not.toMatch(/I’m Assisa/)
    expect(start).toMatch(/PIN, password, OTP, BVN or NIN/)
    const pidgin = speaking('pcm', () => kioskStart('text-touch', WORKFLOW, true).say.join(' '))
    expect(pidgin).toMatch(/^Make we fill your transaction complaint form together\./)
    expect(pidgin).not.toMatch(/oya/i)
  })

  it('no identity step after the name: the ID is checked at the desk', () => {
    let r = atKiosk()
    r = applyTurn(r, respond(r, 'Ada Eze'))
    expect(r.phase).not.toBe('identity')
    expect(said(r)).not.toMatch(/confirm your details/)
    expect(r.phase).toBe('story')
  })

  it('confirmed: her thanks, and the form is ready (who is attending is asked next, then the reference)', () => {
    const SAMPLE: Record<string, string> = { money: '20000', date: '2026-11-08', phone: '0803 123 4567', account: '0123456789', email: 'ada@example.com', address: '12 Allen Avenue, Ikeja, Lagos' }
    const values = Object.fromEntries(
      WORKFLOW.fields.map((f) => [f.key, { value: f.options?.[0] ?? SAMPLE[f.kind] ?? 'Ada Eze', source: 'customer' as const, at: 1, checked: true }]),
    )
    const r = { ...atKiosk(), phase: 'readback' as const, values }
    const turn = respond(r, 'Yes, that’s correct')
    expect(turn.phase).toBe('confirmed')
    expect(turn.say.join(' ')).toMatch(/Thank you for confirming, .+\. Your form is ready\./)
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
