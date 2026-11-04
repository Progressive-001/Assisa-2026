import { beforeEach, describe, expect, it } from 'vitest'
import { demoStats, noteStep, resetDemoStats } from '../../server/demoStats.ts'

// "Try the demo" step counts: how many demos reach each step today. Counts only, no content.
describe('demo step counts', () => {
  beforeEach(() => resetDemoStats())
  const t0 = Date.parse('2026-11-04T10:00:00Z')

  it('counts each demo once per step', () => {
    noteStep('demo-aaaaaaaa', 'hello', t0)
    noteStep('demo-aaaaaaaa', 'hello', t0)
    noteStep('demo-bbbbbbbb', 'hello', t0)
    noteStep('demo-aaaaaaaa', 'explain', t0)
    expect(demoStats(t0)).toEqual({ date: '2026-11-04', hello: 2, explain: 1, check: 0, done: 0 })
  })

  it('starts again each day', () => {
    noteStep('demo-aaaaaaaa', 'done', t0)
    expect(demoStats(t0 + 24 * 60 * 60 * 1000).done).toBe(0)
  })

  it('accepts only known steps and plain random ids (nothing personal)', () => {
    expect(noteStep('demo-aaaaaaaa', 'paid', t0)).toBe(false)
    expect(noteStep('ada@example.com', 'hello', t0)).toBe(false)
    expect(noteStep('short', 'hello', t0)).toBe(false)
    expect(noteStep(42, 'hello', t0)).toBe(false)
    expect(demoStats(t0).hello).toBe(0)
  })
})
