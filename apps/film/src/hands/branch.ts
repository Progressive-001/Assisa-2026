// "In the branch too": banks already answer their customers on the phone, and that works. Assisa
// is the same kind of help, brought into the branch: she listens at the counter, in the customer's
// own words, and hands the staff everything complete. Nothing is replaced: the bank's app, its
// staff, and now Assisa.
//
// It names no bank and no bank's assistant. It claims only the languages that are live today
// (English and Pidgin) and says the other three are coming.
import { createElement } from 'react'
import BranchScenes, { type BranchTimes } from './BranchScenes'
import { shot, TABLET } from './shots'
import { cue, lineLength, pauseEnd, VOICE, WORDS, type Line, type Span, type Spot, type Story } from './story'

/** The narrator's words. The close uses the same recording as the other people-led films. */
const SCRIPT: Record<string, string> = {
  p1: 'Your bank already answers you on your phone.',
  p2: 'But some things still bring you to the branch.',
  p3: 'So now, the branch has someone who listens too.',
  p4: 'Say it the way you say it. She takes it down in your own words.',
  p5: 'The customer is heard. The staff receive it complete.',
  p6: 'In English and in Pidgin today. Yorùbá, Igbo and Hausa are coming.',
  p7: 'Nothing is replaced. Your app. Your staff. And now, Assisa.',
  h14: 'Assisa. You talk. We take it down.',
}

function build(): Story {
  let t = 0.6
  const say = (id: string, gap = 0.3): Line => {
    const from = t
    const to = from + lineLength(id, SCRIPT)
    t = to + gap
    return { id, from, to }
  }
  const beat = (l: Line, n: number, share: number) => l.from + (pauseEnd(l.id, n) ?? (l.to - l.from) * share)

  // ── The bank's own assistant, on her phone. Then the things a phone can't settle.
  // (A beat after he finishes, so the bank's answer can be read.)
  const p1 = say('p1', 1.5)
  const p2 = say('p2', 0.6)
  // ── Assisa, in the branch.
  const lift = t
  const p3 = say('p3', 0.3)
  const wetin = say('wetin', 0.45)
  const story = t
  t += 1.2
  const p4 = say('p4', 0.2)
  // The form pops out on his second sentence, and fills.
  // (He takes small breaths inside each sentence too: the break between them is his longest pause.)
  const breaks = VOICE.p4?.pauses ?? []
  const between = breaks.length ? breaks.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a))[1] : (p4.to - p4.from) * 0.45
  const formAt = p4.from + between - 0.25
  const f0 = formAt + 0.4
  const fill = {
    name: [f0, f0 + 0.5] as Span,
    account: [f0 + 0.55, f0 + 1.1] as Span,
    tick: [f0 + 1.15, f0 + 1.4] as Span,
    amount: [f0 + 1.45, f0 + 1.75] as Span,
    words: [f0 + 1.8, Math.max(f0 + 2.6, p4.to)] as Span,
  }
  t = Math.max(t, fill.words[1] + 0.25)
  const correct = say('correct', 0.25)
  const yes = t
  const confirmed = yes + 0.75
  t = confirmed + 0.7
  // ── Both sides.
  const p5 = say('p5', 0.6)
  // ── The languages, on a map of Nigeria.
  const p6 = say('p6', 0.7)
  // ── Nothing is replaced: each card lands on its words.
  // (A beat after "And now, Assisa", so the three cards can be taken in together.)
  const p7 = say('p7', 1.5)
  const h14 = say('h14', 0.2)
  const tags: [number, number] = [beat(h14, 0, 0.3) - 0.12, beat(h14, 1, 0.58) - 0.12]
  const pill = h14.to + 0.2
  const end = pill + 2.3

  const at = {
    phone: 0,
    hall: p2.from - 0.25,
    walk: lift - 0.15,
    speak: wetin.from - 0.35,
    form: formAt,
    desk: p5.from - 0.25,
    after: p6.from - 0.3,
    close: h14.from - 0.35,
  }
  const times: BranchTimes = {
    chat: { from: 0.2, until: at.hall, at: [p1.from + 0.2, p1.from + 1.1, p1.from + 2.0] },
    // Each coming language appears on its own word: "Yorùbá, | Igbo | and Hausa are coming."
    map: { from: at.after, until: p7.from - 0.3, live: p6.from + 0.15, soon: [beat(p6, 0, 0.5) - 0.1, beat(p6, 1, 0.62) - 0.1, beat(p6, 2, 0.74) - 0.1] },
    trio: { from: p7.from - 0.3, until: at.close, at: [beat(p7, 0, 0.36) - 0.1, beat(p7, 1, 0.55) - 0.1, beat(p7, 2, 0.72) - 0.1] },
  }
  const BELOW: Spot = { tag: [56, 1264], say: [56, 1404] }
  return {
    id: 'branch',
    end,
    script: SCRIPT,
    narration: [p1, p2, p3, p4, p5, p6, p7, h14],
    assisa: [wetin, correct],
    big: ['h14'],
    shots: [
      shot('phone', 'home', at.phone, 'after'),
      shot('hall', 'hall', at.hall, 'before'),
      shot('walk', 'walk', at.walk, 'after'),
      shot('speak', 'speak', at.speak, 'after'),
      shot('form', 'speakStill', at.form, 'after', true),
      shot('desk', 'desk', at.desk, 'after'),
      // The map, the three cards and the close all sit over the hall, soft.
      shot('after', 'hallStill', at.after, 'after', true),
    ],
    facts: [{ text: ['40 people', 'every desk busy'], from: p2.from + 0.8, to: at.walk - 0.1 }],
    people: [
      { shot: 'phone', at: p1.from, name: 'Ada', role: 'AT HOME · ON HER BANK’S APP', wide: { tag: [110, 800] }, tall: { tag: [56, 1100] } },
      { shot: 'walk', at: p3.from, name: 'Mama Kehinde', role: 'AT THE BRANCH', wide: { tag: [110, 700] }, tall: BELOW },
      { shot: 'speak', at: at.speak + 0.3, name: 'Mama Kehinde', role: 'SAYS IT, IN PIDGIN', say: `“${WORDS.story}”`, said: true, sayAt: story, wide: { tag: [80, 620], say: [80, 790] }, tall: BELOW },
      { shot: 'desk', at: p5.from, name: 'Amaka', role: 'CUSTOMER SERVICE', wide: { tag: [90, 770] }, tall: { tag: [56, 1100] } },
    ],
    headlines: [],
    screens: [{ shot: 'speak', quad: TABLET.speak.quad, words: WORDS.wetin, live: true, line: { from: TABLET.speak.mic, to: TABLET.speak.ear, at: story - 0.1 } }],
    form: { shot: 'form', fill, ask: correct.from, yes, confirmed, story: WORDS.story, details: WORDS.details },
    care: { shot: 'desk', land: p5.from + 0.15, rows: [beat(p5, 0, 0.5) - 0.1], complaints: [{ title: 'Transfer not received', who: 'Kehinde Ogundeyi', amount: '₦50,000' }] },
    close: { at: at.close, mark: h14.from, tags, pill },
    sound: {
      lift,
      cues: [
        // Her bank's assistant answers her.
        ...times.chat.at.map((c) => cue(c, 'pop.wav', 0.26)),
        // The branch has someone who listens too.
        cue(lift - 1.3, 'riser.wav', 0.2),
        cue(lift, 'impact-soft.wav', 0.42),
        cue(story, 'pop.wav', 0.38),
        cue(fill.name[0], 'mixkit-sfx-2367.mp3', 0.4, 0.5),
        ...Array.from({ length: 5 }, (_, i) => cue(fill.account[0] + (i + 0.5) * 0.11, i % 2 ? 'tick-low.wav' : 'tick.wav', 0.32)),
        cue(fill.tick[0], 'swish-thin.wav', 0.24),
        cue(fill.amount[0], 'tick.wav', 0.3),
        cue(fill.words[0], 'mixkit-sfx-2367.mp3', 0.4, 0.8),
        cue(yes, 'pop.wav', 0.38),
        cue(confirmed - 0.15, 'mixkit-sfx-2867.mp3', 0.4),
        cue(beat(p5, 0, 0.5) - 0.1, 'pop.wav', 0.34),
        // The map lights up; the three coming languages; the three cards.
        cue(times.map.live, 'glimmer.wav', 0.3),
        ...times.map.soon.map((c) => cue(c, 'tick-low.wav', 0.3)),
        ...times.trio.at.map((c) => cue(c, 'pop.wav', 0.34)),
        // The close.
        cue(h14.from, 'impact-soft.wav', 0.46),
        cue(h14.from + 0.02, 'glimmer.wav', 0.28),
        cue(pill, 'pop.wav', 0.34),
      ],
    },
    extra: (p) => createElement(BranchScenes, { ...p, times }),
  }
}

export const BRANCH = build()
