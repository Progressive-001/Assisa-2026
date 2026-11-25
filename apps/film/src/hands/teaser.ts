// The teaser ("One Monday" on the website): under twenty seconds, cut from the people-led films.
// Ngozi checks the time; a full hall, and the question; a customer says it; the form fills itself;
// it reaches Amaka; the bank's answer reaches the customer at her shop; Assisa's mark. It is one more
// story for the same scenes, and it uses lines the narrator has already recorded, so it needs no new
// recording. The shots between the narrator's lines are carried by the pictures and the music.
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

  // ── Ngozi, on her break; then a full hall, and the question asked over it.
  const h7 = line('h7', 1.9, 1.7)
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
  // ── What happens next, in two looks: it reaches Amaka, and the bank's answer reaches the shop.
  const desk = Math.max(fill.words[1] + 0.9, h9.to + 0.5) - 0.35
  const shop = desk + 1.5
  const notify = shop + 0.45
  // ── The close.
  const after = shop + 2.1
  const h14 = line('h14', after + 0.35, 2.6)
  const tags: [number, number] = [h14.from + (pauseEnd('h14', 0) ?? 0.8) - 0.12, h14.from + (pauseEnd('h14', 1) ?? 1.5) - 0.12]
  const pill = h14.to + 0.2
  const end = Math.max(15, pill + 1.6)

  const at = { ngozi: 0, hall: h7.from - 0.25, speak: lift - 0.15, form: h9.from + 0.15, desk, shop, after }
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
    shots: [
      shot('ngozi', 'ngozi', at.ngozi, 'before'),
      shot('hall', 'hall', at.hall, 'before'),
      shot('speak', 'speak', at.speak, 'after'),
      shot('form', 'speakStill', at.form, 'after', true),
      shot('desk', 'desk', at.desk, 'after'),
      shot('shop', 'shop', at.shop, 'after'),
      shot('after', 'hallStill', at.after, 'after', true),
    ],
    facts: [{ text: ['40 people', 'every desk busy'], from: 0.45, to: at.hall - 0.1 }],
    people: [
      { shot: 'ngozi', at: 0.3, name: 'Ngozi', role: 'ON HER BREAK · 30 MINUTES', wide: { tag: [110, 690] }, tall: BELOW },
      { shot: 'speak', at: at.speak + 0.3, name: 'Mama Kehinde', role: 'SAYS IT, IN HER OWN WORDS', say: `“${WORDS.story}”`, said: true, sayAt: story, wide: { tag: [80, 620], say: [80, 790] }, tall: BELOW },
      { shot: 'desk', at: at.desk + 0.2, name: 'Amaka', role: 'READS IT ONCE', wide: { tag: [90, 770] }, tall: { tag: [56, 1100] } },
      { shot: 'shop', at: at.shop + 0.2, name: 'Mama Kehinde', role: 'AT HER SHOP · WEDNESDAY', wide: { tag: [1440, 150] }, tall: { tag: [56, 1100] } },
    ],
    headlines: [{ lines: WORDS.ask, at: ask, until: lift }],
    screens: [{ shot: 'speak', quad: TABLET.speak.quad, words: WORDS.wetin, live: true, line: { from: TABLET.speak.mic, to: TABLET.speak.ear, at: story - 0.1 } }],
    form: { shot: 'form', fill, asks: [{ at: wetin.from, words: WORDS.wetin }], says: [{ at: story, until: never, text: WORDS.story }], yes: never, confirmed: never, story: WORDS.story, details: WORDS.details },
    phone: { shot: 'shop', notify },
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
        cue(notify, 'pop.wav', 0.32),
        cue(h14.from, 'impact-soft.wav', 0.46),
        cue(h14.from + 0.02, 'glimmer.wav', 0.28),
        cue(pill, 'pop.wav', 0.34),
      ],
    },
  }
}

export const TEASER = build()
