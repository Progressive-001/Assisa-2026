// What a staff member is told when a refund can't be approved because no bank system is connected
// (server/cases.ts refuses it): plain words, and what to do instead.
import { describe, expect, it } from 'vitest'
import { REFUSAL } from '../../src/features/case/caseWords'

describe('no bank system connected', () => {
  it('says so in plain words, with what to do next', () => {
    expect(REFUSAL['no-bank']).toBe('No bank system is connected here, so nothing can be paid from Assisa. Handle it the bank’s usual way.')
    expect(REFUSAL['no-bank']).not.toMatch(/\bAI\b/)
  })
})
