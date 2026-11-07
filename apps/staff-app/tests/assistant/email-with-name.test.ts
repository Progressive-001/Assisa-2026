// Live test, 7 Nov 2026: "Adeniyi Adejumo, two two one at gmail dot com." became "221@gmail.com".
// The AI took the name at the start of the email for the name itself; Assisa's own reading of the
// words had the whole address. When the missing part is the customer's name, the whole address wins.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { respond } from '../../src/features/assistant/agent'
import { emailWithName } from '../../src/features/assistant/evidence'
import type { Interpretation } from '../../src/features/assistant/interpret'

const v = (value: string, at = 1): FieldValue => ({ value, source: 'customer', at })
const req = (phase: AssistedRequest['phase'], values: AssistedRequest['values'], asking: AssistedRequest['asking'] = null) =>
  ({ phase, values, asking, chat: [] }) as unknown as AssistedRequest
const ai = (o: Partial<Interpretation>): Interpretation => ({ intent: 'answer', details: [], ask_for: [], declined: [], story: null, other_service: null, reply: null, ...o })
const valueOf = (t: ReturnType<typeof respond>, key: string) => t.values?.find((u) => u.key === key)?.value.value

const LINE = 'Adeniyi Adejumo, two two one at gmail dot com.'

describe('an email that starts with the customer’s name keeps the name', () => {
  it('the live case: asked for the email, the AI kept only "221"', () => {
    const t = respond(
      req('ask', { customerName: v('Adeniyi Adejumo') }, { key: 'email', mode: 'ask' }),
      LINE,
      ai({ details: [{ field: 'customerName', value: 'Adeniyi Adejumo', is_correction: false }, { field: 'email', value: '221@gmail.com', is_correction: false }] }),
    )
    expect(valueOf(t, 'email')).toBe('adeniyiadejumo221@gmail.com')
  })

  it('correcting the email after the read-back, said straight out or after tapping "Email"', () => {
    const values = { customerName: v('Adeniyi Adejumo'), email: v('adeniyi@gmail.com') }
    const read = ai({ intent: 'correction', details: [{ field: 'email', value: '221@gmail.com', is_correction: true }] })
    expect(valueOf(respond(req('correct', values), LINE, read), 'email')).toBe('adeniyiadejumo221@gmail.com')
    expect(valueOf(respond(req('ask', values, { key: 'email', mode: 'ask', fix: true }), LINE, read), 'email')).toBe('adeniyiadejumo221@gmail.com')
  })

  it('first name only, surname first, or a name said in the same message', () => {
    expect(emailWithName('221@gmail.com', 'Adeniyi two two one at gmail dot com', ['Adeniyi Adejumo'])).toBe('adeniyi221@gmail.com')
    expect(emailWithName('221@gmail.com', 'Adejumo Adeniyi two two one at gmail dot com', ['Adeniyi Adejumo'])).toBe('adejumoadeniyi221@gmail.com')
    expect(emailWithName('7@yahoo.com', 'Chioma Eze seven at yahoo dot com', ['Chioma Eze'])).toBe('chiomaeze7@yahoo.com')
  })

  it('other words are never added to an address', () => {
    // Not the customer's name: the AI's reading stands.
    expect(emailWithName('ada@gmail.com', 'the email should be ada at gmail dot com', ['Ada Eze'])).toBe('ada@gmail.com')
    expect(emailWithName('221@gmail.com', 'Tunde two two one at gmail dot com', ['Adeniyi Adejumo'])).toBe('221@gmail.com')
    // A different provider, or no name known: unchanged.
    expect(emailWithName('221@yahoo.com', LINE, ['Adeniyi Adejumo'])).toBe('221@yahoo.com')
    expect(emailWithName('221@gmail.com', LINE, [])).toBe('221@gmail.com')
    // The AI already had it all.
    expect(emailWithName('adeniyiadejumo221@gmail.com', LINE, ['Adeniyi Adejumo'])).toBe('adeniyiadejumo221@gmail.com')
  })
})
