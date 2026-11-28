// Every question a form asks in the demo has an answer to tap (27 Nov 2026): on a visitor's own
// order form "What is your city?" had nothing to tap, after questions that did. Now each question has
// a sensible made-up answer, or its own options under it; tapped one after another, they fill the
// whole form, with no "Sorry, I didn't get that" on the way. Rules only: nothing is called.
import { describe, expect, it } from 'vitest'
import { normalise } from '../../src/features/forms/normalise'
import { registerForms } from '../../src/data/forms'
import { SAMPLE_FORM } from '../../src/data/sampleForm'
import { quickReplies, respond } from '../../src/features/assistant/agent'
import { answerFor, askedDetail, madeUpForForm } from '../../src/features/guest/kioskDemo'
import { applyTurn } from '../../src/features/request/requestOps'
import type { AssistedRequest, Workflow } from '../../src/types'
import { ORDER_PAGES, ORDER_READING } from '../forms/fixtures/orderForm'

const order = normalise(structuredClone(ORDER_READING), 'demo-form-order-tap', ORDER_PAGES.map((p) => ({ w: p.w, h: p.h, layout: p.layout })))
if (!order.ok) throw new Error('not read')
registerForms([order.form, SAMPLE_FORM])

/** Tap through the whole form: the made-up answer, or the first of the question's own options. */
function tapThrough(form: Workflow) {
  let r = {
    id: 'AR-TAP', workflowId: form.id, branch: 'Yaba Branch', staffName: 'Kiosk', createdAt: 0, status: 'draft', phase: 'name', asking: null, chat: [],
    notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [], channel: 'kiosk',
  } as unknown as AssistedRequest
  const person = madeUpForForm(form)
  const asked: string[] = []
  const nothingToTap: string[] = []
  const stumbles: string[] = []
  for (let turn = 0; turn < 60 && (r.phase === 'name' || r.phase === 'ask'); turn++) {
    const key = r.phase === 'name' ? 'customerName' : r.asking!.key
    asked.push(key)
    const made = askedDetail(r, person)
    const tap = made ? answerFor(made) : quickReplies(r)[0]
    if (!tap) {
      nothingToTap.push(key)
      break
    }
    const reply = respond(r, tap)
    if (/didn’t (quite )?get|didn’t catch|trouble/i.test(reply.say.join(' '))) stumbles.push(`${key}: ${reply.say.join(' ')}`)
    r = applyTurn(r, reply)
  }
  return { r, asked, nothingToTap, stumbles }
}

describe('a made-up answer to tap for every question', () => {
  for (const form of [order.form, SAMPLE_FORM]) {
    it(`${form.name}: tapped from the name to the read-back`, () => {
      const { r, nothingToTap, stumbles } = tapThrough(form)
      expect(nothingToTap).toEqual([])
      expect(stumbles).toEqual([])
      expect(r.phase).toBe('readback')
    })
  }

  it('the order form’s city has its answer (filled already by the address)', () => {
    const city = madeUpForForm(order.form).find((d) => d.key === 'city')
    expect(city?.value).toBe('Ikeja')
    // The address already holds the city and state: she never asks for them.
    expect(tapThrough(order.form).asked).not.toContain('city')
  })

  it('a question answered by its own options offers those, not a made-up one too', () => {
    expect(madeUpForForm(order.form).some((d) => d.key === 'repeatCustomer')).toBe(false)
  })

  it('every made-up email is on an example domain', () => {
    for (const d of madeUpForForm(order.form)) if (d.value.includes('@')) expect(d.value).toMatch(/@example\.com$/)
  })
})
