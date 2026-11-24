// The teaser: fifteen seconds for social media, cut from the people-led films. A full hall; the
// question; a customer says it; the form fills itself; Assisa's mark. It is one more story for the
// same scenes, and it uses lines the narrator has already recorded, so it needs no new recording.
import { shot, TABLET } from './shots'
import { cue, pauseEnd, VOICE, WORDS, type Line, type Span, type Spot, type Story } from './story'

/** The narrator's words: each is a line from one of the films, with the same recording. */
const SCRIPT: Record<string, string> = {
  h7: 'What if they could just say it?',
  h9: 'In her own words. The form fills itself.',
  h14: 'Assisa. You talk. We take it down.',
}

function build(): Story {
  /** A line placed at a moment: it lasts as long as its recording (or a fair guess before it is recorded). */
  const line = (id: string, from: number, guess: number): Line => ({ id, from, to: from + (VOICE[id]?.to ?? guess) })

  // ── A full hall, and the question asked over it.
  const h7 = line('h7', 1.3, 1.7)
  const ask: [number, number] = [h7.from - 0.15, h7.from + (h7.to - h7.from) * 0.45]
  // ── She says it.
  const lift = h7.to + 0.3
  const wetin = line('wetin', lift + 0.3, 0.8)
  const story = wetin.to + 0.1
  // ── The form fills itself, beside Assisa's screen.
  const h9 = line('h9', story + 1.1, 3.8)
  const f0 = h9.from + 0.5
  const fill = {
    name: [f0, f0 + 0.5] as Span,
    account: [f0 + 0.55, f0 + 1.1] as Span,
    tick: [f0 + 1.15, f0 + 1.4] as Span,
    amount: [f0 + 1.45, f0 + 1.75] as Span,
    // Her sentence is finished a beat before the close, so it can be read whole.
    words: [f0 + 1.8, f0 + 2.7] as Span,
  }
  // ── The close.
  const h14 = line('h14', Math.max(fill.words[1] + 0.9, h9.to + 0.5), 2.6)
  const tags: [number, number] = [h14.from + (pauseEnd('h14', 0) ?? 0.8) - 0.12, h14.from + (pauseEnd('h14', 1) ?? 1.5) - 0.12]
  const pill = h14.to + 0.2
  const end = Math.max(15, pill + 2.0)

  const at = { hall: 0, speak: lift - 0.15, form: h9.from + 0.15, after: h14.from - 0.35 }
  const BELOW: Spot = { tag: [56, 1264], say: [56, 1404] }
  // A teaser stops before she is asked to confirm: those moments never come.
  const never = end + 10
  return {
    id: 'teaser',
    end,
    script: SCRIPT,
    narration: [h7, h9, h14],
    assisa: [wetin],
    big: ['h7', 'h14'],
    shots: [shot('hall', 'hall', at.hall, 'before'), shot('speak', 'speak', at.speak, 'after'), shot('form', 'speakStill', at.form, 'after', true), shot('after', 'hallStill', at.after, 'after', true)],
    facts: [{ text: ['40 people', 'every desk busy'], from: 0.45, to: ask[0] - 0.1 }],
    people: [{ shot: 'speak', at: at.speak + 0.3, name: 'Mama Kehinde', role: 'SAYS IT, IN HER OWN WORDS', say: `“${WORDS.story}”`, said: true, sayAt: story, wide: { tag: [80, 620], say: [80, 790] }, tall: BELOW }],
    headlines: [{ lines: WORDS.ask, at: ask, until: lift }],
    screens: [{ shot: 'speak', quad: TABLET.speak.quad, words: WORDS.wetin, live: true, line: { from: TABLET.speak.mic, to: TABLET.speak.ear, at: story - 0.1 } }],
    form: { shot: 'form', fill, asks: [{ at: wetin.from, words: WORDS.wetin }], says: [{ at: story, until: never, text: WORDS.story }], yes: never, confirmed: never, story: WORDS.story, details: WORDS.details },
    close: { at: at.after, mark: h14.from, tags, pill },
    sound: {
      lift,
      cues: [
        cue(ask[1], 'glimmer.wav', 0.28),
        cue(lift - 1.1, 'riser.wav', 0.2),
        cue(lift, 'impact-soft.wav', 0.42),
        cue(story, 'pop.wav', 0.38),
        cue(fill.name[0], 'mixkit-sfx-2367.mp3', 0.4, 0.5),
        ...Array.from({ length: 5 }, (_, i) => cue(fill.account[0] + (i + 0.5) * 0.11, i % 2 ? 'tick-low.wav' : 'tick.wav', 0.32)),
        cue(fill.tick[0], 'swish-thin.wav', 0.24),
        cue(fill.amount[0], 'tick.wav', 0.3),
        cue(fill.words[0], 'mixkit-sfx-2367.mp3', 0.4, 0.8),
        cue(h14.from, 'impact-soft.wav', 0.46),
        cue(h14.from + 0.02, 'glimmer.wav', 0.28),
        cue(pill, 'pop.wav', 0.34),
      ],
    },
  }
}

export const TEASER = build()
