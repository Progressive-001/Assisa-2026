// "Someone tricked me": a scam described in the customer's own words.
//
// A scam used to fall to "Something else" — the one complaint type Assisa does not look into — so a
// visitor who described their own situation got the one path where nothing happens. The card is
// compromised the moment the details leave, so she stops it first and hands the money to the fraud
// team; nobody at a desk can undo a transfer faster than a card can be closed.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { WORKFLOW } from '../../src/data/workflow'
import { respond } from '../../src/features/assistant/agent'
import { canInvestigate, investigate } from '../../src/features/resolve/investigate'
import { ACT } from '../../src/features/resolve/policy'
import { EN } from '../../src/features/language/lines/en'

const caseSaySafeNow = EN.caseSaySafeNow

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })

/** The visitor's own words, which is the path that used to dead-end. */
const STORY = 'Last Friday a man called me saying he was from the bank. He told me to move 80,000 naira to a new account and the money is gone now.'

function confirmed(over: Partial<AssistedRequest> = {}): AssistedRequest {
  return {
    id: 'AR-SCAM1',
    workflowId: WORKFLOW.id,
    branch: 'Yaba Branch',
    staffName: 'T. Bello',
    createdAt: 1,
    status: 'draft',
    phase: 'confirmed',
    asking: null,
    chat: [],
    notice: { choice: 'text-touch', at: 1 },
    identity: { state: 'verified' },
    narrative: '',
    quarantined: 0,
    values: {
      customerName: v('Kabiru Yusuf'),
      accountNumber: v('2059394884'),
      phone: v('0803 123 4567'),
      address: v('12 Allen Avenue, Ikeja'),
      complaintType: v('Someone tricked me (scam)'),
      txnDate: v('2026-11-20'),
      amount: v('80000'),
      txnType: v('Transfer'),
      channel: v('Mobile app'),
      resolution: v('Refund or reverse it'),
      description: v(STORY),
    },
    version: 3,
    confirmedVersion: 3,
    handoff: 'sandbox',
    idempotencyKey: 'key-1',
    audit: [],
    ...over,
  } as AssistedRequest
}

describe('a scam, in their own words', () => {
  it('is understood from the story, so she never has to ask which of five it was', () => {
    const t = respond({ ...confirmed(), phase: 'story', asking: null, values: {} } as AssistedRequest, STORY)
    const type = t.values?.find((u) => u.key === 'complaintType')
    expect(type?.value?.value).toBe('Someone tricked me (scam)')
  })

  it('is a complaint Assisa can look into, not “Something else”', () => {
    expect(canInvestigate(confirmed())).toBe(true)
    expect(canInvestigate(confirmed({ values: { ...confirmed().values, complaintType: v('Something else') } }))).toBe(false)
  })

  it('stops the card first, then hands the money to the fraud team', async () => {
    const steps: NonNullable<AssistedRequest['caseFile']>[] = []
    for await (const c of investigate(confirmed(), { policy: ACT, pace: 0 })) steps.push(c)
    const last = steps.at(-1)!
    expect(last.outcome).toBe('card-blocked')
    expect(last.action).toMatchObject({ kind: 'block-card', byAssisa: true })
    expect(last.checks.map((c) => c.kind)).toContain('card')
    expect(last.due).toBeGreaterThan(Date.now())
  })

  it('where the bank keeps blocking for staff, says it is urgent instead of pretending', async () => {
    const steps: NonNullable<AssistedRequest['caseFile']>[] = []
    // A policy that does not let her act alone.
    for await (const c of investigate(confirmed(), { policy: { ...ACT, blockCardAlone: false }, pace: 0 })) steps.push(c)
    const last = steps.at(-1)!
    expect(last.state).toBe('staff')
    expect(last.reason).toMatch(/^Urgent: block the card.*someone has the customer/i)
    expect(last.action).toBeUndefined()
  })

  it('says what she did, and does not send them to a queue', () => {
    expect(caseSaySafeNow({ to: ', Kabiru' })).toMatch(/blocked the card/)
    expect(caseSaySafeNow({ to: ', Kabiru' })).toMatch(/nothing else is waiting/)
  })
})
