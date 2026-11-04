import { describe, expect, it } from 'vitest'
import { refusalOf } from '../../src/features/voice/refusal'

// A "429 too many requests" means different things; the chat must say which, not always "credit".
describe('why a voice service refused', () => {
  it('the guest demo’s own hourly cap', () => {
    expect(refusalOf('Guest limit reached Guest limit reached')).toBe('demo')
  })
  it('OpenAI credit or budget used up', () => {
    expect(refusalOf('Voice service unavailable {"error":{"message":"You exceeded your current quota, please check your plan and billing details.","type":"insufficient_quota"}}')).toBe('credit')
  })
  it('a rate limit (too many requests at once) is not called a credit problem', () => {
    expect(refusalOf('Voice service unavailable {"error":{"message":"Rate limit reached for gpt-4o-mini-tts on requests per min (RPM)","type":"requests"}}')).toBe('busy')
    expect(refusalOf(undefined)).toBe('busy')
  })
})
