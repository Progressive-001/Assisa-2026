import { beforeEach, describe, expect, it } from 'vitest'
import { FRAME, RATE } from '../../src/features/voice/focus/frames'
import { FocusSession } from '../../src/features/voice/focus/session'
import { FocusedTurn } from '../../src/features/voice/focus/turn'
import { clip, fan, far, gain, keyboard, listen, mix, resetNoise, secondsOf } from './room'

// Focused listening in a simulated bank hall (Plan §12, test matrix). The customer is Zira (near the
// screen); David is a staff member or another customer. All audio is generated locally; no service is called.

const learned = () => {
  // The customer's first answers ("my name is…", what happened) teach Assisa their voice.
  const s = new FocusSession()
  for (const name of ['zira-name', 'zira-story']) {
    const { result } = listen(mix(secondsOf(clip(name)) + 0.8, [clip(name), 0.3]), { session: s })
    result?.commit()
  }
  return s
}

const seconds = (x?: Float32Array | null) => (x ? x.length / RATE : 0)
/** The recorded voices start with a little silence: where the speech really begins (s). */
const leadingSilence = (x: Float32Array) => x.findIndex((v) => Math.abs(v) > 0.01) / RATE

beforeEach(() => resetNoise(7))

describe('Hearing the customer (Phase 1: noise, clicks, speech)', () => {
  it('a customer in a quiet room is heard, start to end, first syllable included', () => {
    const story = clip('zira-story')
    const { result, events } = listen(mix(secondsOf(story) + 1, [story, 0.4]), { session: new FocusSession() })
    expect(events.map((e) => e.e)).toEqual(['start', 'end'])
    expect(events[0].at).toBeLessThan(0.75)
    expect(seconds(result?.audio)).toBeGreaterThan(secondsOf(story) * 0.85)
    expect(result?.heard.focus).toBe('unknown') // the voice isn't learned yet
  })

  it('fan and air-conditioning noise alone never starts a turn', () => {
    const { result, events } = listen(mix(6, [fan(6 * RATE, -28), 0]), { session: new FocusSession(), waitMs: 5000 })
    expect(events.map((e) => e.e)).toEqual(['end'])
    expect(result).toBeNull()
  })

  it('keyboard clicks nearby never start a turn', () => {
    const { result, events } = listen(mix(6, [keyboard(6 * RATE, -12), 0]), { session: new FocusSession(), waitMs: 5000 })
    expect(events.map((e) => e.e)).toEqual(['end'])
    expect(result).toBeNull()
  })

  it('the customer is heard over a fan and a keyboard', () => {
    const date = clip('zira-date')
    const len = secondsOf(date) + 1.5
    const quiet = listen(mix(len, [date, 0.5]), { session: learned() }).result
    const { result } = listen(mix(len, [date, 0.5], [fan(len * RATE, -34), 0], [keyboard(len * RATE, -22), 0]), { session: learned() })
    // As much of the customer's speech as in a quiet room.
    expect(seconds(result?.audio)).toBeGreaterThan(seconds(quiet?.audio) * 0.9)
    expect(result?.heard.focus).toBe('customer')
  })
})

describe('Remembering the customer’s voice for one conversation (Phase 2)', () => {
  it('learns the voice from the first answers, then recognises it', () => {
    const s = learned()
    expect(s.ready).toBe(true)
    const amount = clip('zira-amount')
    const { result } = listen(mix(secondsOf(amount) + 1, [amount, 0.3]), { session: s })
    expect(result?.heard.focus).toBe('customer')
  })

  it('a staff member talking farther away is ignored: no turn, nothing sent to be transcribed', () => {
    const counter = far(clip('david-counter'), -10)
    const { result, events } = listen(mix(5, [counter, 0.5]), { session: learned(), waitMs: 4000 })
    expect(result).toBeNull()
    expect(events.at(-1)?.e).toBe('end')
  })

  it('“Please go to counter four” behind the customer’s answer is cut out; the turn ends when the customer stops', () => {
    const amount = clip('zira-amount')
    const counter = far(clip('david-network'), -9)
    const talkEnds = 0.3 + secondsOf(amount)
    const { result, events } = listen(mix(talkEnds + 4, [amount, 0.3], [counter, talkEnds + 0.5]), { session: learned() })
    const end = events.find((e) => e.e === 'end')!
    // Ends about a pause after the customer, not after the staff member's 3 seconds of talking.
    expect(end.at).toBeLessThan(talkEnds + 1.1 + 1.0)
    expect(seconds(result?.audio)).toBeLessThan(secondsOf(amount) + 1.0)
    expect(result?.heard.focus).toBe('customer')
  })

  it('before the voice is learned, a quieter different voice in the same turn is still left out', () => {
    const amount = clip('zira-amount')
    const counter = far(clip('david-counter'), -15)
    const talkEnds = 0.3 + secondsOf(amount)
    const { result } = listen(mix(talkEnds + 3, [amount, 0.3], [counter, talkEnds + 0.4]), { session: new FocusSession(), silenceMs: 2400 })
    expect(result?.heard.ignoredMs).toBeGreaterThan(0)
    expect(seconds(result?.audio)).toBeLessThan(secondsOf(amount) + 1.0)
  })

  it('a different voice right at the screen is not silently dropped: it is passed on as “unsure”', () => {
    const counter = gain(clip('david-counter'), 0)
    const { result } = listen(mix(secondsOf(counter) + 1, [counter, 0.3]), { session: learned() })
    expect(result).not.toBeNull()
    expect(result?.heard.focus).toBe('unsure')
  })

  it('when the customer and someone close by talk over each other, it is flagged (Assisa asks again)', () => {
    const story = clip('zira-story')
    const other = gain(clip('david-network'), 1)
    const { result } = listen(mix(secondsOf(story) + 1.5, [story, 0.3], [other, 0.8]), { session: learned(), silenceMs: 1100 })
    expect(result).not.toBeNull()
    expect(result!.heard.focus === 'unsure' || result!.heard.overlap).toBe(true)
  })

  it('two other people chatting well away from the screen never start a turn', () => {
    const a = far(clip('david-network'), -14)
    const b = far(clip('david-amount'), -16)
    const { result } = listen(mix(6, [a, 0.3], [b, 1.5]), { session: learned(), waitMs: 5000 })
    expect(result).toBeNull()
  })

  it('a turn heard as “unsure” or overlapping does not teach Assisa the wrong voice', () => {
    const s = learned()
    const before = s.customer.n
    const counter = clip('david-counter')
    const { result } = listen(mix(secondsOf(counter) + 1, [counter, 0.3]), { session: s })
    result?.commit()
    expect(s.customer.n).toBe(before)
  })

  it('if a different voice answers from the screen twice, Assisa follows the new voice', () => {
    const s = learned()
    for (const name of ['david-amount', 'david-network']) {
      const { result } = listen(mix(secondsOf(clip(name)) + 1, [clip(name), 0.3]), { session: s })
      result?.commit()
    }
    const counter = clip('david-counter')
    const { result } = listen(mix(secondsOf(counter) + 1, [counter, 0.3]), { session: s })
    expect(result?.heard.focus).toBe('customer')
  })
})

describe('Assisa’s own voice and cutting in (Phase 1: echo, barge-in)', () => {
  // Here the customer is David and Assisa's voice (from the speakers) is Zira.
  it('Assisa’s echo from the speakers does not count as the customer cutting in', () => {
    const assisa = far(clip('zira-assisa'), -16)
    const talking = 0.2 + secondsOf(assisa)
    const { events } = listen(mix(talking + 0.5, [assisa, 0.2]), { session: new FocusSession(), holdUntil: talking, waitMs: 3000 })
    expect(events.filter((e) => e.e === 'start')).toEqual([])
  })

  it('the customer can cut in while Assisa is talking', () => {
    const assisa = far(clip('zira-assisa'), -16)
    const answer = clip('david-amount')
    const talking = 0.2 + secondsOf(assisa)
    const { events, result } = listen(mix(talking + 3, [assisa, 0.2], [answer, 1.2]), { session: new FocusSession(), holdUntil: talking })
    const start = events.find((e) => e.e === 'start')
    expect(start).toBeDefined()
    // Heard while Assisa is still talking: a person interrupting says a few clear syllables over her,
    // and it takes about a second for her to stop and for the ears to be sure it is a voice.
    expect(start!.at).toBeGreaterThan(1.2)
    expect(start!.at).toBeLessThan(Math.min(talking, 1.2 + leadingSilence(answer) + 1.2))
    // Their words are kept from where they rose over her: the first syllable or two of a cut-in are
    // the quietest part of it, and the turn starts once the voice is sure (about 0.4 s in).
    expect(seconds(result?.audio)).toBeGreaterThan(secondsOf(answer) * 0.6)
  })

  it('a word, a knock or the room does not cut her off', () => {
    // The room at the level of her own voice from the speaker: a keyboard, and a single short word.
    const assisa = far(clip('zira-assisa'), -16)
    const talking = 0.2 + secondsOf(assisa)
    const word = clip('david-amount').subarray(0, Math.round(0.3 * RATE))
    const { events } = listen(
      mix(talking + 0.5, [assisa, 0.2], [keyboard(talking * RATE, -14), 0.1], [word, 1.4], [keyboard(0.4 * RATE, -16), 2.6]),
      { session: new FocusSession(), holdUntil: talking, waitMs: 2000 },
    )
    expect(events.filter((e) => e.e === 'start')).toEqual([])
  })
})

describe('They tapped to speak: the voice at the screen is theirs', () => {
  it('a customer speaking far more softly than before is left out when she listens by herself…', () => {
    const soft = gain(clip('zira-date'), -18)
    const { result } = listen(mix(secondsOf(soft) + 1.5, [soft, 0.3]), { session: learned(), waitMs: 3000 })
    expect(result).toBeNull()
  })

  it('…and heard once they have tapped the microphone', () => {
    const soft = gain(clip('zira-date'), -18)
    const { result } = listen(mix(secondsOf(soft) + 1.5, [soft, 0.3]), { session: learned(), waitMs: 3000, sure: true })
    expect(result).not.toBeNull()
    // Most of what they said, not a clipped start.
    expect(seconds(result?.audio)).toBeGreaterThan(secondsOf(clip('zira-date')) * 0.6)
  })

  it('a different, quieter voice answering after a tap is passed on in doubt, never as the customer', () => {
    const other = far(clip('david-amount'), -10)
    const { result } = listen(mix(secondsOf(other) + 1.5, [other, 0.3]), { session: learned(), waitMs: 3000, sure: true })
    expect(result).not.toBeNull()
    expect(result?.heard.focus).toBe('unsure')
  })

  it('a tap doesn’t make noise into speech: a fan and a keyboard still start nothing', () => {
    const { result } = listen(mix(6, [fan(6 * RATE, -28), 0], [keyboard(6 * RATE, -12), 0]), { session: learned(), waitMs: 5000, sure: true })
    expect(result).toBeNull()
  })
})

describe('Limits', () => {
  it('a turn never runs past its maximum length', () => {
    const long = mix(26, ...Array.from({ length: 9 }, (_, i) => [clip('zira-story'), i * 2.9] as [Float32Array, number]))
    const { events } = listen(long, { session: new FocusSession(), maxMs: 20000 })
    const end = events.find((e) => e.e === 'end')
    expect(end && end.at).toBeLessThanOrEqual(21)
  })
})

describe('Audio as Chrome’s microphone really delivers it (echo cancellation and noise suppression on)', () => {
  // Captured from Chrome's real microphone path (fake device playing: the customer's name, their
  // story, then a staff member talking farther away). See fixtures/README.md.
  it('hears the name and the whole story, learns the voice, then leaves out the staff member', () => {
    const audio = clip('chrome-mic-session')
    const s = new FocusSession()
    let at = 0
    const next = (waitMs: number) => {
      const turn = new FocusedTurn({ session: s, waitMs })
      const events: string[] = []
      for (; at + FRAME <= audio.length; at += FRAME) {
        const e = turn.push(audio.subarray(at, at + FRAME))
        if (e) events.push(e)
        if (e === 'end' || (e === 'start' && events.includes('ignored'))) break
      }
      at += FRAME
      turn.result?.commit()
      return { result: turn.result, events }
    }
    const name = next(9000)
    expect(seconds(name.result?.audio)).toBeGreaterThan(1.2)
    const story = next(9000)
    expect(seconds(story.result?.audio)).toBeGreaterThan(3.5)
    expect(s.ready).toBe(true)
    const staff = next(5000)
    expect(staff.events[0]).toBe('start')
    expect(staff.events[1]).toBe('ignored')
  })
})

describe('What staff see (counts only)', () => {
  it('counts each echo or far-away voice once, not once per audio frame', () => {
    const s = learned()
    const counts: Record<string, number> = {}
    s.count = (key) => void (counts[key] = (counts[key] ?? 0) + 1)
    listen(mix(6, [far(clip('david-network'), -16), 0.3]), { session: s, waitMs: 5000 })
    expect(counts.ignored ?? 0).toBeGreaterThan(0)
    expect(counts.ignored ?? 0).toBeLessThan(6)
  })
})

// A phone playing an Instagram video, or a television, in the room with the customer. It used to
// answer the first question, be learned as "the customer", and then the customer's own voice was
// doubted or left out for the rest of the conversation — they were ignored in their own conversation.
describe('Someone else’s video playing beside the customer (Phase 2: background media)', () => {
  const answer = (s: FocusSession, x: Float32Array) => {
    const { result } = listen(mix(secondsOf(x) + 1.2, [x, 0.3]), { session: s })
    result?.commit()
    return result
  }

  it('a video answering the first question is not learned as the customer', () => {
    const s = new FocusSession()
    answer(s, gain(clip('david-amount'), 0))
    expect(s.ready).toBe(false)
  })

  it('a video first, then the customer: every word of theirs is kept and never doubted', () => {
    const s = new FocusSession()
    answer(s, gain(clip('david-amount'), 0))
    for (const name of ['zira-name', 'zira-story']) {
      const turn = answer(s, clip(name))
      expect(turn).not.toBeNull()
      // Not "unsure": doubted words have to answer her question exactly, or she says she didn't
      // catch it — the customer repeating themselves at a screen that cannot hear them.
      expect(turn?.heard.focus).not.toBe('unsure')
    }
    expect(s.ready).toBe(true)
    expect(answer(s, clip('zira-amount'))?.heard.focus).toBe('customer')
  })

  it('a television across the room first does not become the customer either', () => {
    const s = new FocusSession()
    answer(s, far(clip('david-network'), -14))
    for (const name of ['zira-name', 'zira-story']) expect(answer(s, clip(name))?.heard.focus).not.toBe('unsure')
    expect(answer(s, clip('zira-amount'))?.heard.focus).toBe('customer')
  })

  it('the customer first, then a video: they keep their voiceprint and are recognised again after it', () => {
    const s = learned()
    const before = s.customer.n
    const video = answer(s, gain(clip('david-amount'), 0))
    // Not taken as them (it is not learned into their voice), and not thrown away unheard either.
    expect(s.customer.n).toBe(before)
    expect(video).not.toBeNull()
    expect(answer(s, clip('zira-amount'))?.heard.focus).toBe('customer')
  })

  it('two answers from the customer settle the voice: the second is already the customer', () => {
    const s = new FocusSession()
    answer(s, clip('zira-name'))
    expect(s.ready).toBe(false) // one answer is not enough: it could be a video
    answer(s, clip('zira-story'))
    expect(s.ready).toBe(true)
    expect(answer(s, clip('zira-amount'))?.heard.focus).toBe('customer')
  })
})
