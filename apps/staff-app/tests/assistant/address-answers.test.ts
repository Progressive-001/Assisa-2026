// A home address is a place, not a greeting (found by walking /try, 15 Nov 2026): "Praise the Lord",
// "Good morning" and "thank you" were all written into the address box and the form moved on, while
// "Amen", "ok" and "no" were refused. A rep would never write a blessing into an address box, and
// they would answer the greeting rather than repeat the question at them.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { registerForms } from '../../src/data/forms'
import { SAMPLE_FORM } from '../../src/data/sampleForm'
import { respond } from '../../src/features/assistant/agent'
import { addressIn } from '../../src/features/assistant/understand'
import { blessingGiven, helloThere } from '../../src/features/assistant/offTopic'

registerForms([SAMPLE_FORM])
const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })

function request(): AssistedRequest {
  return {
    id: 'AR-ADDR', workflowId: SAMPLE_FORM.id, branch: 'Yaba Branch', staffName: 'T. Bello', createdAt: 1, status: 'draft', phase: 'ask', asking: { key: 'address', mode: 'ask' },
    chat: [], notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0,
    values: { customerName: v('Ada Eze') }, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
  } as unknown as AssistedRequest
}

describe('a home address is a place, not a greeting', () => {
  it('reads a real address', () => {
    expect(addressIn('12 Allen Avenue, Ikeja, Lagos')).toBe('12 Allen Avenue, Ikeja, Lagos')
    expect(addressIn('my address is 7 Bode Thomas Street, Surulere')).toBe('7 Bode Thomas Street, Surulere')
    // Two words is still an address ("Ikeja Lagos"); a street name with three words is fine too.
    expect(addressIn('Ikeja Lagos')).toBe('Ikeja Lagos')
    expect(addressIn('4 Opebi Road')).toBe('4 Opebi Road')
  })

  it('refuses a greeting, a blessing, thanks, and a bare word', () => {
    for (const t of ['Praise the Lord', 'Good morning', 'thank you', 'Thank you so much', 'Amen', 'God bless you', 'ok', 'no', 'yes', 'hello'])
      expect(addressIn(t), t).toBeUndefined()
  })

  it('never writes one of those into the form', () => {
    for (const t of ['Praise the Lord', 'Good morning', 'thank you', 'Amen', 'ok', 'no']) {
      const turn = respond(request(), t)
      expect((turn.values ?? []).some((u) => u.key === 'address'), t).toBe(false)
      // The question is asked again, in the same breath.
      expect(turn.say.join(' ')).toContain('home address')
    }
  })

  it('answers the greeting or blessing warmly before asking again', () => {
    expect(respond(request(), 'Good morning').say.join(' ')).toContain('Good to see you too')
    expect(respond(request(), 'Praise the Lord').say.join(' ')).toContain('Amen, and thank you')
    expect(respond(request(), 'thank you').say.join(' ')).toContain('kind of you')
    expect(helloThere('Good morning')).toBe(true)
    expect(helloThere('Hello, how are you?')).toBe(true)
    expect(blessingGiven('Amen')).toBe(true)
    // Not greetings: a real address, and a sentence that starts with one.
    expect(helloThere('12 Allen Avenue, Ikeja')).toBe(false)
    expect(helloThere('Hi Level Estate, Block 4')).toBe(false)
  })

  it('still puts a real address on the form and moves on', () => {
    const turn = respond(request(), '12 Allen Avenue, Ikeja, Lagos')
    const u = (turn.values ?? []).find((x) => x.key === 'address')
    expect(u?.value?.value).toBe('12 Allen Avenue, Ikeja, Lagos')
    expect(u?.value?.skipped ?? false).toBe(false)
    expect(turn.asking?.key).not.toBe('address')
  })
})
