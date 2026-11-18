// The customer spoke and Assisa didn't get it: what she does next. Never silence for long, and
// never a nag.
import { describe, expect, it } from 'vitest'
import { heardAgain, noMisses, onMiss, type Miss, type Misses } from '../../src/features/voice/missed'

/** Several misses in a row: what she did for each. */
const run = (kinds: Miss[], from: Misses = noMisses()) => {
  let m = from
  const did = kinds.map((kind) => {
    const { next, action } = onMiss(m, kind)
    m = next
    return action
  })
  return { did, m }
}

describe('their words were lost on the way (the listening service failed)', () => {
  it('she says so at once: they spoke, and it is hers to own up to', () => {
    expect(run(['lost']).did).toEqual(['say'])
  })

  it('a second time, she offers typing or the staff member', () => {
    expect(run(['lost', 'lost']).did).toEqual(['say', 'offer'])
  })

  it('after the offer she doesn’t repeat herself at every miss: again only after several more', () => {
    expect(run(['lost', 'lost', 'lost', 'lost', 'lost', 'lost']).did).toEqual(['say', 'offer', 'listen', 'listen', 'offer', 'listen'])
  })
})

describe('a voice, but no words came of it', () => {
  it('the first time she listens again quietly: it may be only a noise', () => {
    expect(run(['no-words']).did).toEqual(['listen'])
  })

  it('the second time in a row she says she didn’t catch it', () => {
    expect(run(['no-words', 'no-words']).did).toEqual(['listen', 'say'])
  })

  it('and if it goes on: one quiet try, then the offer', () => {
    expect(run(['no-words', 'no-words', 'no-words', 'no-words']).did).toEqual(['listen', 'say', 'listen', 'offer'])
  })
})

describe('a voice left out as someone else’s', () => {
  it('once or twice is the room: she listens on', () => {
    expect(run(['left-out', 'left-out']).did).toEqual(['listen', 'listen'])
  })

  it('three times running, with nothing heard between: it may be the customer speaking softly, so she asks', () => {
    expect(run(['left-out', 'left-out', 'left-out']).did).toEqual(['listen', 'listen', 'say'])
  })

  it('she asks that once in a conversation: a busy hall never makes her nag', () => {
    const first = run(['left-out', 'left-out', 'left-out'])
    const later = run(['left-out', 'left-out', 'left-out', 'left-out', 'left-out', 'left-out'], heardAgain(first.m))
    expect(later.did).toEqual(['listen', 'listen', 'listen', 'listen', 'listen', 'listen'])
  })

  it('never on top of an apology she has just made', () => {
    expect(run(['lost', 'left-out', 'left-out', 'left-out']).did).toEqual(['say', 'listen', 'listen', 'listen'])
  })
})

describe('the customer is heard', () => {
  it('starts it all again: the next miss is treated as the first', () => {
    const { m } = run(['lost', 'lost'])
    expect(run(['no-words', 'no-words'], heardAgain(m)).did).toEqual(['listen', 'say'])
  })
})

describe('she can’t listen at all just now (no listening service will answer)', () => {
  it('she says so aloud, once: a notice on the screen is no use to someone who can’t read it', () => {
    expect(run(['cannot', 'cannot', 'cannot']).did).toEqual(['cannot', 'nothing', 'nothing'])
  })

  it('a typed answer doesn’t make her say it again; hearing them by voice does (listening is back)', () => {
    const { m } = run(['cannot'])
    expect(run(['cannot'], heardAgain(m, false)).did).toEqual(['nothing'])
    expect(run(['cannot'], heardAgain(m)).did).toEqual(['cannot'])
  })
})
