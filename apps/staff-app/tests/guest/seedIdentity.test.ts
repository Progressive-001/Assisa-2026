// The demo's made-up identity, seeded from the situation the visitor picked.
//
// With a situation chosen, the visitor has already been handed a name, phone, account and address.
// Assisa used to ask for all four anyway — five questions about who they are before the thing the
// demo exists to show. On their own words nothing is seeded: there the details are theirs to give.
import { describe, expect, it } from 'vitest'
import { SCENARIOS, seedIdentity } from '../../src/features/guest/scenarios'
import { WORKFLOW } from '../../src/data/workflow'
import { nextStep } from '../../src/features/assistant/agent'
import type { FieldValue } from '../../src/types'

const s = SCENARIOS[0]

describe('the demo’s made-up identity', () => {
  it('is the situation’s own details, from the tile they tapped', () => {
    const seeded = seedIdentity(s, 1)
    const of = (label: string) => s.details.find((d) => d.label === label)!.value
    expect(seeded.customerName.value).toBe(of('Name'))
    expect(seeded.phone.value).toBe(of('Phone'))
    expect(seeded.accountNumber.value).toBe(of('Account'))
    expect(seeded.address.value).toBe(of('Address'))
  })

  it('is marked as the demo’s own facts, not as something the customer said', () => {
    const seeded = seedIdentity(s, 1)
    for (const v of Object.values(seeded)) {
      expect(v.source).toBe('system')
      expect(v.checked).toBe(true)
      expect(v.by).toBe('Demo details')
    }
  })

  it('leaves the email to be asked once — a made-up person does not need one', () => {
    expect(seedIdentity(s).email).toBeUndefined()
  })

  it('turns eight questions into three', () => {
    const at = 1
    const seeded = Object.fromEntries(Object.entries(seedIdentity(s, at)).map(([k, v]) => [k, v as FieldValue]))
    const step = nextStep(seeded, WORKFLOW)
    // Straight to the thing the demo is about, not to "may I know your name".
    expect(step.phase).not.toBe('name')
    expect(step.asking?.key).not.toBe('customerName')
    expect(step.asking?.key).not.toBe('accountNumber')
    expect(step.asking?.key).not.toBe('phone')
    expect(step.asking?.key).not.toBe('address')
  })
})
