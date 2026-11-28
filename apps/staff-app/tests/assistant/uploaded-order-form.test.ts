// Filling in a visitor's own ORDER FORM on /try (27 Nov 2026), by her own rules (nothing is called):
// - the address answer held the city and the state, yet she asked "What is your city?";
// - "No" to "Are you a repeat customer?" came back as "I've noted your repeat customer, No.";
// - with nobody speaking, she said "Sorry, I didn't catch that" again and again.
import { describe, expect, it } from 'vitest'
import { normalise } from '../../src/features/forms/normalise'
import { registerForms } from '../../src/data/forms'
import { heardNothing, respond } from '../../src/features/assistant/agent'
import { addressParts } from '../../src/features/forms/addressParts'
import { applyTurn } from '../../src/features/request/requestOps'
import type { AssistedRequest } from '../../src/types'
import { ORDER_PAGES, ORDER_READING } from '../forms/fixtures/orderForm'

const read = normalise(structuredClone(ORDER_READING), 'demo-form-order-talk', ORDER_PAGES.map((p) => ({ w: p.w, h: p.h, layout: p.layout })))
if (!read.ok) throw new Error('not read')
const FORM = read.form
registerForms([FORM])

function start(): AssistedRequest {
  return {
    id: 'AR-ORDER', workflowId: FORM.id, branch: 'Yaba Branch', staffName: 'Kiosk', createdAt: 0, status: 'draft', phase: 'name', asking: null, chat: [],
    notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [], channel: 'kiosk',
  } as unknown as AssistedRequest
}
function talk(...lines: string[]) {
  let r = start()
  let said = ''
  for (const line of lines) {
    const turn = respond(r, line)
    said = turn.say.join(' ')
    r = applyTurn(r, turn)
  }
  return { r, said }
}

describe('one answer, many boxes', () => {
  it('an address with the city and state fills all three, and she goes on to what is missing', () => {
    const { r, said } = talk('My name is Kehinde Ogundeyi', 'No', '12 Allen Avenue, Ikeja, Lagos')
    expect(r.values.address.value).toBe('12 Allen Avenue')
    expect(r.values.city.value).toBe('Ikeja')
    expect(r.values.state.value).toBe('Lagos')
    expect(said).not.toMatch(/city|state/i)
    expect(r.asking?.key).toBe('zip')
  })

  it('only what is plainly there: no state named, nothing split', () => {
    const { r } = talk('My name is Kehinde Ogundeyi', 'No', '12 Allen Avenue, Ikeja')
    expect(r.values.address.value).toBe('12 Allen Avenue, Ikeja')
    expect(r.values.city).toBeUndefined()
    expect(r.asking?.key).toBe('city')
  })

  it('a box already filled is never written over, and a form without such boxes is left as it is', () => {
    expect(addressParts(FORM, '12 Allen Avenue, Ikeja, Lagos State', (k) => k === 'state')).toBeUndefined()
    expect(addressParts(FORM, '3 Broad Street, Lagos Island, Lagos State', () => false)).toEqual({ street: '3 Broad Street', city: { key: 'city', value: 'Lagos Island' }, state: { key: 'state', value: 'Lagos' } })
    expect(addressParts({ ...FORM, fields: FORM.fields.filter((f) => f.key !== 'city' && f.key !== 'state') }, '12 Allen Avenue, Ikeja, Lagos', () => false)).toBeUndefined()
  })
})

describe('a tick box, said naturally', () => {
  it('“No” to “Are you a repeat customer?” is a plain “Okay”, then the next question', () => {
    const { r, said } = talk('My name is Kehinde Ogundeyi', 'No')
    expect(r.values.repeatCustomer.value).toBe('No')
    expect(said).not.toMatch(/noted your repeat customer/i)
    expect(said).toMatch(/address/i)
  })
})

describe('silence is not a failed answer', () => {
  const unsure = { spoken: true, heard: { focus: 'unsure' as const, overlap: false, ignoredMs: 0 } }
  it('after she has offered typing, more of the room’s talk is listened past, not apologised for', () => {
    const { r } = talk('My name is Kehinde Ogundeyi', 'No', '12 Allen Avenue, Ikeja, Lagos', '100271', 'kehinde@example.com')
    expect(r.asking?.key).toBe('phone')
    const room = 'the bus to Ikeja is leaving now'
    expect(heardNothing(r, room, unsure)).toBe(false)
    expect(heardNothing({ ...r, unclearHeard: 2 }, room, unsure)).toBe(true)
    // An answer is still an answer, from any voice.
    expect(heardNothing({ ...r, unclearHeard: 2 }, 'my number is 0803 123 4567', unsure)).toBe(false)
  })
})
