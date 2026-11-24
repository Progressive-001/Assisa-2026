// The demo's made-up situation must not ask the visitor who they are (24 Nov 2026).
//
// Seen on /try: the visitor picked "My transfer didn't arrive", the form already showed
// "Kehinde Ogundeyi" and the account, phone and address — and Assisa's next line was
// "Please, wetin be your name?". The details were put on the form *after* the conversation had
// already been started, so her opening had been written as though the form were blank. The first
// thing the demo did was fail to notice something it had itself just filled in.
//
// A made-up situation exists so the visitor never has to supply a real name or number. It must be
// the whole way through: asked for no detail the scenario already gave.
import { describe, expect, it } from 'vitest'
import { SCENARIOS, seedIdentity } from '../../src/features/guest/scenarios'
import { kioskStart, nextStep } from '../../src/features/assistant/agent'
import { withValue } from '../../src/features/request/requestOps'
import { WORKFLOW } from '../../src/data/workflow'
import type { AssistedRequest } from '../../src/types'

const blank = () => ({ id: 'x', workflowId: 'txn-complaint', values: {}, chat: [], phase: 'greet', audit: [] }) as unknown as AssistedRequest

/** The form as the demo starts it: the scenario's details already on it. */
function seeded(i = 0) {
  const s = SCENARIOS[i]
  let r = blank()
  for (const [k, v] of Object.entries(seedIdentity(s))) r = withValue(r, k, v as never, 'Demo details')
  return { scenario: s, request: r }
}

describe('the demo’s opening with a made-up situation', () => {
  for (const i of [0, 1, 2, 3]) {
    it(`never asks for the name of situation ${i + 1}: it is already on the form`, () => {
      const { scenario, request } = seeded(i)
      const turn = kioskStart('voice-or-text', WORKFLOW, true, request.values)
      const said = turn.say.join(' ')
      // Not the name question, and not the name as an outstanding question.
      expect(said).not.toMatch(/what(’s| is) your name|may i know your name|wetin be your name/i)
      expect(turn.asking?.key).not.toBe('customerName')
      expect(turn.phase).not.toBe('name')
      // Greeted by the name it already has.
      const first = scenario.details.find((d) => d.label === 'Name')!.value.split(' ')[0]
      expect(said).toContain(first)
    })
  }

  it('asks nothing it was already given: not the name, phone, account or address', () => {
    const { request } = seeded(0)
    const turn = kioskStart('voice-or-text', WORKFLOW, true, request.values)
    for (const given of ['customerName', 'phone', 'accountNumber', 'address']) expect(turn.asking?.key).not.toBe(given)
    // The first thing it does still need is the email, which a made-up person never has.
    expect(turn.asking?.key).toBe('email')
  })

  it('still says never to share a PIN, password or OTP', () => {
    const { request } = seeded(2)
    const said = kioskStart('voice-or-text', WORKFLOW, true, request.values).say.join(' ')
    expect(said).toMatch(/PIN/)
    expect(said).toMatch(/password/)
    expect(said).toMatch(/OTP/)
  })

  it('still asks the name when the visitor is using their own words', () => {
    // Nothing is seeded then, so asking is right. (The opening carries the question in her words,
    // as it always has, rather than as a structured `asking`.)
    const turn = kioskStart('voice-or-text', WORKFLOW, true, {})
    expect(turn.say.join(' ')).toMatch(/what(’s| is) your name|may i know your name/i)
    expect(turn.phase).toBe('name')
  })

  it('the questions it then asks are the ones the form still needs, in the form’s own order', () => {
    const { request } = seeded(1)
    const first = kioskStart('voice-or-text', WORKFLOW, true, request.values)
    expect(first.asking).toEqual(nextStep(request.values, WORKFLOW).asking)
  })
})
