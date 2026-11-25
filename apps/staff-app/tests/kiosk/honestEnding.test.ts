// A real kiosk in a branch never reports an investigation that did not happen. With no bank's
// systems connected, a signed-in kiosk used to run the pretend bank on a real customer's complaint,
// say "Assisa has looked into it. Your case is ready at the desk" and show a made-up ticket
// "CMP-SBX-…" (audit, 25 Nov 2026). Now it ends honestly: the form is with the staff, who will go
// through it. The public demo keeps its pretend bank, on a screen that says it is a demo.
import { describe, expect, it } from 'vitest'
import { bankConnected, bankFromStatus, setBankConnected } from '../../src/features/bank/connected'
import { investigatesHere, kioskEnding } from '../../src/features/case/investigateHere'
import { mayInvestigate } from '../../src/features/case/caseWords'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'
import type { CaseFile } from '../../src/types'
import { complaint, TRANSFER } from '../resolve/helpers'

const atKiosk = () => complaint(TRANSFER, { channel: 'kiosk', identity: { state: 'not-checked' }, status: 'draft', handoff: 'print' })
const madeUp: CaseFile = { state: 'approval', outcome: 'refund-ready', ticket: 'CMP-SBX-482913', checks: [{ kind: 'ticket', state: 'done', at: 3 }], startedAt: 1 }

describe('is a real bank connected?', () => {
  it('not unless the server says so: none is today', () => {
    expect(bankConnected()).toBe(false)
    expect(bankFromStatus(null)).toBe(false)
    expect(bankFromStatus({})).toBe(false)
    expect(bankFromStatus({ mock: true, openai: { configured: true } })).toBe(false)
    expect(bankFromStatus({ bank: {} })).toBe(false)
    expect(bankFromStatus({ bank: { connected: 'yes' } })).toBe(false)
    expect(bankFromStatus({ bank: { connected: true } })).toBe(true)
  })
  it('what the server said is remembered', () => {
    setBankConnected(true)
    expect(bankConnected()).toBe(true)
    setBankConnected(false)
    expect(bankConnected()).toBe(false)
  })
})

describe('who looks into a confirmed complaint', () => {
  it('a signed-in kiosk with no bank connected: nobody pretends to', () => {
    const r = atKiosk()
    // It is a complaint Assisa could look into, if a bank were there to ask.
    expect(mayInvestigate(r)).toBe(true)
    expect(investigatesHere(r, { guest: false, bankConnected: false })).toBe(false)
  })
  it('a signed-in kiosk with the bank’s systems connected: she does', () => {
    expect(investigatesHere(atKiosk(), { guest: false, bankConnected: true })).toBe(true)
  })
  it('the public demo keeps its pretend bank', () => {
    expect(investigatesHere(atKiosk(), { guest: true, bankConnected: false })).toBe(true)
    expect(investigatesHere(complaint(TRANSFER), { guest: true, bankConnected: false })).toBe(true)
  })
  it('a complaint she could never look into stays with staff everywhere', () => {
    const other = complaint({ ...TRANSFER, complaintType: 'Something else' }, { channel: 'kiosk' })
    for (const where of [{ guest: true, bankConnected: false }, { guest: false, bankConnected: true }, { guest: false, bankConnected: false }]) {
      expect(investigatesHere(other, where)).toBe(false)
    }
  })
})

describe('the kiosk’s last screen', () => {
  it('no bank connected: the form and its own reference, never a ticket, whatever the request carries', () => {
    expect(kioskEnding(atKiosk(), { guest: false, bankConnected: false })).toBe('form')
    expect(kioskEnding({ ...atKiosk(), caseFile: madeUp }, { guest: false, bankConnected: false })).toBe('form')
  })
  it('a ticket only when one was really opened: the bank is connected, or it is the demo', () => {
    expect(kioskEnding({ ...atKiosk(), caseFile: madeUp }, { guest: false, bankConnected: true })).toBe('case')
    expect(kioskEnding({ ...atKiosk(), caseFile: madeUp }, { guest: true, bankConnected: false })).toBe('case')
    // Still being looked into, or no ticket: nothing to show yet.
    expect(kioskEnding({ ...atKiosk(), caseFile: { state: 'checking', checks: [], startedAt: 1 } }, { guest: false, bankConnected: true })).toBe('form')
    expect(kioskEnding(atKiosk(), { guest: false, bankConnected: true })).toBe('form')
  })
})

describe('what the customer is told at the end', () => {
  it.each([['English', EN], ['Pidgin', PCM]] as const)('%s: the form is with the staff, who will go through it; nothing was looked into', (_name, T) => {
    expect(T.kioskReady).toMatch(/staff/i)
    for (const line of [T.kioskReady, T.kioskReference, T.kioskRefSaidDesk, T.kioskRefSaid({ staff: 'T. Bello' })]) {
      expect(line).not.toMatch(/looked into|don check|ticket|investigat|\bAI\b/i)
    }
  })
})
