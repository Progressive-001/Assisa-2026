// "Behind the glass": the same Monday, from the staff's side of the counter. Amaka is good at her
// job and is one of the few people serving forty. Her morning goes on forms, not on complaints. Then
// Assisa listens first, and what reaches her is typed, complete and confirmed.
//
// It is a second cut of the pictures made for "Not enough hands", with two of its own (the hall
// from her side, and the forms on her desk) and its own narration. Assisa does not replace Amaka in
// any scene: in the second half she is doing the part of the work that needs a person.
import { createElement } from 'react'
import FormTroubles from './FormTroubles'
import { shot, TABLET } from './shots'
import { clockFace, cue, formTalk, lineLength, pauseEnd, pauseStart, runOn, VOICE, WORDS, type Line, type Span, type Spot, type Story } from './story'

/** The narrator's words. Two lines are the same as in the other film, and use the same recordings. */
const SCRIPT: Record<string, string> = {
  g1: 'This is Amaka. Customer service, Ikoyi branch.',
  g2: 'Monday, nine-twelve. Forty people. Every desk is busy.',
  g3: 'Every complaint starts with a form. And most forms start with a question.',
  g4: 'A name she can’t read. An account number, one digit short.',
  g5: 'Ten-forty. She is not slow. She is one person.',
  h7: 'What if they could just say it?',
  g6: 'Now Assisa listens first.',
  g7: 'Each customer says it in their own words, and confirms it.',
  g8: 'What reaches Amaka is complete. Typed. Confirmed. Ready to review.',
  g9: 'Her morning goes to answers, not to forms.',
  g10: 'And when she has looked into it, she reaches them.',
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
  /** A moment inside a line: where the voice comes back after its `n`th pause, or a share of the line. */
  const beat = (l: Line, n: number, share: number) => l.from + (pauseEnd(l.id, n) ?? (l.to - l.from) * share)

  // ── Amaka, and her hall.
  const g1 = say('g1', 0.4)
  const g2 = say('g2')
  // ── Her morning: forms.
  const g3 = say('g3')
  const g4 = say('g4', 0.4)
  const troubles: [number, number] = [g4.from + 0.15, beat(g4, 0, 0.45) - 0.1]
  // ── 10:40. It is not her; it is the arithmetic.
  const g5 = say('g5', 0.7)
  const roll: Span = [g5.from - 0.1, g5.from + (pauseStart('g5', 0) ?? 1.0) + 0.25]
  const notSlow: [number, number] = [beat(g5, 0, 0.3) - 0.12, beat(g5, 1, 0.64) - 0.12]
  // ── The question.
  const h7 = say('h7', 1.0)
  const ask: [number, number] = [h7.from - 0.15, h7.from + (h7.to - h7.from) * 0.45]
  // ── The same morning, with Assisa in the hall.
  const lift = t
  const g6 = say('g6', 0.4)
  // Assisa goes down the form with her, box by box; the narrator speaks over her story, not over Assisa.
  const talk = formTalk(t, lineLength('g7', SCRIPT))
  const g7: Line = { id: 'g7', from: talk.narrateAt, to: talk.narrateAt + lineLength('g7', SCRIPT) }
  const { fill, yes, confirmed } = talk
  const story = talk.sayName
  t = talk.end
  // ── What reaches her: each row lands on its word ("Typed." "Confirmed." "Ready to review.").
  const g8 = say('g8', 0.3)
  // (He pauses once before them too, after "What reaches Amaka": the rows take his last three pauses.)
  const breaks = (VOICE.g8?.pauses ?? []).slice(-3)
  const rows = [0.42, 0.6, 0.78].map((share, i) => g8.from + (breaks.length === 3 ? breaks[i][1] : (g8.to - g8.from) * share))
  const g9 = say('g9', 0.5)
  // ── Later; and the close.
  // (A beat after he finishes, so the message on her phone can be read.)
  const g10 = say('g10', 1.5)
  const notify = beat(g10, 0, 0.6) - 0.1
  const h14 = say('h14', 0.2)
  const tags: [number, number] = [beat(h14, 0, 0.3) - 0.12, beat(h14, 1, 0.58) - 0.12]
  const pill = h14.to + 0.2
  const end = pill + 2.3

  const at = {
    amaka: 0,
    view: g2.from - 0.2,
    bello: g3.from - 0.2,
    forms: g4.from - 0.2,
    late: g5.from - 0.25,
    walk: lift - 0.15,
    speak: talk.lines[0].from - 0.35,
    form: talk.formAt,
    desk: g8.from - 0.25,
    looks: g9.from + 0.15,
    shop: g10.from - 0.25,
    close: h14.from - 0.35,
  }
  const BELOW: Spot = { tag: [56, 1264], say: [56, 1404] }
  return {
    id: 'glass',
    end,
    script: SCRIPT,
    narration: [g1, g2, g3, g4, g5, h7, g6, g7, g8, g9, g10, h14],
    assisa: talk.lines,
    // "She is not slow / She is one person", the question and the close are on screen in large type.
    big: ['g5', 'h7', 'h14'],
    shots: [
      shot('amaka', 'before', at.amaka, 'before'),
      shot('view', 'view', at.view, 'before'),
      shot('bello', 'bello', at.bello, 'before'),
      shot('forms', 'forms', at.forms, 'before'),
      shot('late', 'viewStill', at.late, 'late'),
      shot('walk', 'walk', at.walk, 'after'),
      shot('speak', 'speak', at.speak, 'after'),
      shot('form', 'speakStill', at.form, 'after', true),
      shot('desk', 'desk', at.desk, 'after'),
      shot('looks', 'looksUp', at.looks, 'after'),
      shot('shop', 'shop', at.shop, 'after'),
      shot('close', 'deskStill', at.close, 'after', true),
    ],
    clock: (now) => {
      if (now >= at.shop) return { day: 'WED', text: '2:30' }
      // Before the doors open.
      if (now < at.view) return { day: 'MON', text: '7:50' }
      const minutes = now < lift - 0.15 ? runOn(now, roll, 552, 640) : now < at.speak ? 552 : now < at.form ? 553 : now < at.desk ? 554 : 555
      return { day: 'MON', text: clockFace(minutes), amber: minutes > 600 }
    },
    clockOut: at.close,
    facts: [
      { text: ['40 people', 'every desk busy'], from: g2.from + 1.2, to: at.bello - 0.1 },
      { text: ['Form 1', 'of 40'], from: g3.from + 0.9, to: at.late - 0.1 },
      { text: ['11 served', '29 still waiting'], from: roll[1], to: ask[0] - 0.1 },
    ],
    people: [
      { shot: 'amaka', at: g1.from, name: 'Amaka', role: 'CUSTOMER SERVICE · IKOYI BRANCH', wide: { tag: [110, 690] }, tall: BELOW },
      { shot: 'bello', at: g3.from + 0.4, name: 'Baba Bello', role: 'CUSTOMER · A044', say: '“Abeg, help me read this one”', wide: { tag: [1250, 150], say: [1250, 300] }, tall: BELOW },
      { shot: 'walk', at: g6.from, name: 'Mama Kehinde', role: 'CUSTOMER · A047', wide: { tag: [110, 700] }, tall: BELOW },
      { shot: 'speak', at: at.speak + 0.3, name: 'Mama Kehinde', role: 'TELLS ASSISA HER NAME', say: `“${WORDS.details.name}”`, said: true, sayAt: story, wide: { tag: [80, 620], say: [80, 790] }, tall: BELOW },
      { shot: 'desk', at: g8.from, name: 'Amaka', role: 'READS IT ONCE', wide: { tag: [90, 770] }, tall: { tag: [56, 1100] } },
      { shot: 'shop', at: g10.from, name: 'Mama Kehinde', role: 'AT HER SHOP · WEDNESDAY', wide: { tag: [1440, 150] }, tall: { tag: [56, 1100] } },
    ],
    headlines: [
      { lines: ['She is not slow', 'She is one person'], at: notSlow, until: g5.to + 0.35 },
      { lines: WORDS.ask, at: ask, until: lift },
    ],
    screens: [{ shot: 'speak', quad: TABLET.speak.quad, words: talk.asks[0].words, live: true, line: { from: TABLET.speak.mic, to: TABLET.speak.ear, at: story - 0.1 } }],
    form: { shot: 'form', fill, asks: talk.asks, says: talk.says, yes, confirmed, story: WORDS.story, details: WORDS.details },
    care: {
      shot: 'desk',
      land: g8.from + 0.15,
      rows,
      complaints: [
        { title: 'Transfer not received', who: 'Kehinde Ogundeyi', amount: '₦50,000' },
        { title: 'Unrecognised debit', who: 'Ngozi Eze', amount: '₦18,500' },
        { title: 'Debited twice', who: 'Bello Adamu', amount: '₦7,200' },
      ],
    },
    phone: { shot: 'shop', notify },
    close: { at: at.close, mark: h14.from, tags, pill },
    sound: {
      lift,
      cues: [
        cue(g1.from + 0.1, 'pop.wav', 0.3),
        cue(g3.from + 0.5, 'pop.wav', 0.3),
        // The forms on her desk, and what is wrong with them.
        cue(at.forms + 0.1, 'mixkit-sfx-1530.mp3', 0.36, 0.8),
        cue(troubles[0], 'mixkit-sfx-2369.mp3', 0.4, 0.6),
        cue(troubles[1], 'tick-low.wav', 0.36),
        // 10:40: the clock ticks on.
        ...Array.from({ length: 8 }, (_, i) => cue(roll[0] + ((i + 0.5) * (roll[1] - roll[0])) / 8, i % 2 ? 'tick-low.wav' : 'tick.wav', 0.3)),
        // The question; Assisa in the hall.
        cue(ask[1], 'glimmer.wav', 0.28),
        cue(lift - 1.3, 'riser.wav', 0.2),
        cue(lift, 'impact-soft.wav', 0.42),
        // The customer says it; the form fills itself.
        ...talk.says.slice(0, 3).map((x) => cue(x.at, 'pop.wav', 0.36)),
        cue(fill.name[0], 'mixkit-sfx-2367.mp3', 0.4, 0.5),
        ...Array.from({ length: 5 }, (_, i) => cue(fill.account[0] + (i + 0.5) * 0.11, i % 2 ? 'tick-low.wav' : 'tick.wav', 0.32)),
        cue(fill.tick[0], 'swish-thin.wav', 0.24),
        cue(fill.amount[0], 'tick.wav', 0.3),
        cue(fill.words[0], 'mixkit-sfx-2367.mp3', 0.4, 0.8),
        cue(yes, 'pop.wav', 0.38),
        cue(confirmed - 0.15, 'mixkit-sfx-2867.mp3', 0.4),
        // What reaches her; later, she reaches them.
        ...rows.map((r) => cue(r, 'pop.wav', 0.34)),
        cue(notify, 'chime.wav', 0.42),
        // The close.
        cue(h14.from, 'impact-soft.wav', 0.46),
        cue(h14.from + 0.02, 'glimmer.wav', 0.28),
        cue(pill, 'pop.wav', 0.34),
      ],
    },
    // Over the stack of forms: the two things that send a form back.
    extra: (p) => createElement(FormTroubles, { ...p, at: troubles, from: at.forms, until: at.late }),
  }
}

export const GLASS = build()
