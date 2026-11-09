// The kiosk's two designs, tried with real customers: each new customer gets the other one, and for
// each visit only counts and times are sent (never anything said or typed).
import { describe, expect, it } from 'vitest'
import { designSwitch, howOf, newVisit, stepOf, VISIT_STEPS } from '../../src/features/kiosk/measure'
import { checkKioskEvent, KIOSK_STEPS } from '../../server/kioskStats'
import type { AssistedRequest } from '../../src/types'

/** The tablet's storage, as a stand-in. */
function storage() {
  const kept = new Map<string, string>()
  return {
    kept,
    get: () =>
      ({
        getItem: (k: string) => kept.get(k) ?? null,
        setItem: (k: string, v: string) => void kept.set(k, v),
      }) as unknown as Storage,
  }
}

describe('which design the next customer gets', () => {
  it('A first, then the other one each time', () => {
    const tablet = storage()
    const designs = designSwitch(tablet.get)
    const seen: string[] = []
    for (let i = 0; i < 4; i++) {
      const d = designs.next('alternate')
      seen.push(d)
      designs.used(d)
    }
    expect(seen).toEqual(['A', 'B', 'A', 'B'])
  })

  it('keeps taking turns after a reload', () => {
    const tablet = storage()
    designSwitch(tablet.get).used('A')
    expect(designSwitch(tablet.get).next('alternate')).toBe('B')
  })

  it('a customer who never started doesn’t use up a turn', () => {
    const designs = designSwitch(storage().get)
    expect(designs.next('alternate')).toBe('A')
    expect(designs.next('alternate')).toBe('A')
  })

  it('staff can keep one design for the session', () => {
    const designs = designSwitch(storage().get)
    designs.used('B')
    expect(designs.next('B')).toBe('B')
    expect(designs.next('A')).toBe('A')
  })

  it('without storage (or when it refuses), it still takes turns in memory', () => {
    const refusing = () =>
      ({
        getItem: () => {
          throw new Error('blocked')
        },
        setItem: () => {
          throw new Error('blocked')
        },
      }) as unknown as Storage
    for (const designs of [designSwitch(() => undefined), designSwitch(refusing)]) {
      designs.used(designs.next('alternate'))
      expect(designs.next('alternate')).toBe('B')
    }
  })
})

describe('one visit', () => {
  const run = () => {
    const sent: Record<string, string | number>[] = []
    let now = 1_000_000
    const visit = newVisit('B', (e) => void sent.push(e), () => now)
    return { sent, visit, later: (s: number) => (now += s * 1000) }
  }

  it('start, the furthest step, the language, speak or type, the time to the reference, the rating', () => {
    const { sent, visit, later } = run()
    // The language is known from the first tap; who is attending comes after the read-back.
    visit.reach('form', { lang: 'pcm' })
    visit.reach('chat', { how: 'type' })
    visit.reach('check')
    visit.reach('staff')
    visit.reach('finish')
    later(185)
    visit.end('finished')
    visit.rate('okay')
    expect(sent.map((e) => e.kind)).toEqual(['start', 'end', 'rating'])
    expect(sent[1]).toMatchObject({ design: 'B', outcome: 'finished', at: 'finish', furthest: 'finish', lang: 'pcm', how: 'type', seconds: 185 })
    expect(sent[2]).toMatchObject({ rating: 'okay' })
    // Every event is one the server accepts: nothing else is ever sent.
    for (const e of sent) expect(checkKioskEvent(e)).toBeDefined()
  })

  it('walked away: where they were, how far they got, and no time', () => {
    const { sent, visit } = run()
    visit.reach('chat')
    visit.reach('form') // went back
    visit.end('away')
    expect(sent[1]).toMatchObject({ outcome: 'away', at: 'form', furthest: 'chat' })
    expect(sent[1]).not.toHaveProperty('seconds')
    expect(checkKioskEvent(sent[1])).toBeDefined()
  })

  it('ends once, and is rated once', () => {
    const { sent, visit } = run()
    visit.end('finished')
    visit.end('left')
    visit.rate('easy')
    visit.rate('hard')
    expect(sent.map((e) => e.kind)).toEqual(['start', 'end', 'rating'])
  })
})

describe('the step, from the conversation', () => {
  const r = (phase: AssistedRequest['phase'], choice?: 'voice-or-text' | 'text-touch') => ({ phase, notice: choice ? { choice, at: 1 } : null }) as AssistedRequest
  it('the read-back is its own step', () => {
    expect(stepOf('chat', r('story'))).toBe('chat')
    expect(stepOf('chat', r('readback'))).toBe('check')
    expect(stepOf('welcome')).toBe('welcome')
    expect(stepOf('staff')).toBe('staff')
    expect(stepOf('preview')).toBe('form')
  })
  it('a visit starts on the form: the steps the old screens had (language, speak or type) are gone', () => {
    expect(VISIT_STEPS).toEqual(['form', 'chat', 'check', 'staff', 'finish'])
    // The server takes exactly the same steps, so nothing the tablet sends is refused.
    expect([...KIOSK_STEPS]).toEqual([...VISIT_STEPS])
    expect(stepOf('language')).toBe('welcome')
    const sent: Record<string, string | number>[] = []
    const visit = newVisit('A', (e) => void sent.push(e))
    visit.end('over')
    expect(sent[1]).toMatchObject({ at: 'form', furthest: 'form' })
  })
  it('speak or type', () => {
    expect(howOf(r('name', 'voice-or-text'))).toBe('speak')
    expect(howOf(r('name', 'text-touch'))).toBe('type')
    expect(howOf(undefined)).toBeUndefined()
  })
})
