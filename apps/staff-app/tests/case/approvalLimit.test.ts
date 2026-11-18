// Who may approve a refund, and up to how much (src/features/case/approvalLimit.ts).
import { describe, expect, it } from 'vitest'
import { approvalLimitFrom, needsManager, STAFF_APPROVAL_LIMIT } from '../../src/features/case/approvalLimit'

describe('the limit a bank sets (APPROVAL_LIMIT_STAFF)', () => {
  it('reads an amount in naira, however it is written', () => {
    expect(approvalLimitFrom('250000')).toBe(250_000)
    expect(approvalLimitFrom('250,000')).toBe(250_000)
    expect(approvalLimitFrom('₦250,000')).toBe(250_000)
    expect(approvalLimitFrom(' 250 000 naira ')).toBe(250_000)
  })

  it('0 means every refund needs a manager', () => {
    expect(approvalLimitFrom('0')).toBe(0)
    expect(needsManager('staff', 1, 0)).toBe(true)
  })

  it('missing, or not an amount: the default, never "no limit" by mistake', () => {
    for (const bad of [undefined, '', 'none', 'unlimited', '-5', '1e9', '12.5', 'abc123']) expect(approvalLimitFrom(bad)).toBe(STAFF_APPROVAL_LIMIT)
  })
})

describe('who must approve', () => {
  it('a staff member: up to the limit, and not a naira more', () => {
    expect(needsManager('staff', 100_000)).toBe(false)
    expect(needsManager('staff', 100_001)).toBe(true)
  })

  it('a manager: any amount', () => {
    expect(needsManager('manager', 9_000_000)).toBe(false)
  })

  it('someone whose role isn’t known is not a manager', () => {
    expect(needsManager(undefined, 100_001)).toBe(true)
  })
})
