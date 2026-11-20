// "Not enough hands": a full bank hall on a Monday, three customers who are each losing something by
// waiting, and the officer behind the glass who has one pair of hands. Then each of them says what
// happened, to Assisa.
//
// Everything is laid out from the real length of the recorded lines (scripts/record-voice.mjs →
// scripts/voice-levels.mjs → film/voice.json); a line that isn't recorded yet is given a fair guess
// from its number of words, so the film can be watched before recording.
import { shot, TABLET } from './shots'
import { clockFace, cue, lineLength, pauseEnd, pauseStart, runOn, WORDS, type Line, type Span, type Spot, type Story } from './story'

/** The narrator's words. They are also the captions, so the film works with the sound off. */
const SCRIPT: Record<string, string> = {
  h1: 'Monday, nine-twelve. Forty people in the hall. Every desk is busy.',
  h2: 'Mama Kehinde closed her shop to be here.',
  h3: 'Baba Bello can’t read the small print.',
  h4: 'Ngozi has thirty minutes.',
  h5: 'And Amaka, behind the glass, has one pair of hands.',
  h6: 'Ten-forty. Nobody here is slow. There are just not enough hands.',
  h7: 'What if they could just say it?',
  h8: 'Mama Kehinde tells Assisa what happened.',
  h9: 'In her own words. The form fills itself.',
  h10: 'Then Ngozi says it. Then Baba Bello.',
  h11: 'Amaka’s team receives each one complete, and ready to review.',
  h12: 'Her hands are free for the answers.',
  h13: 'They go on with their day. When the bank has looked into it, it reaches them.',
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
  // ── The hall as it is.
  const h1 = say('h1')
  const h2 = say('h2')
  const h3 = say('h3')
  const h4 = say('h4')
  const h5 = say('h5', 0.4)
  // ── 10:40. Nobody is slow; there are not enough hands. The clock lands as he finishes saying it.
  const h6 = say('h6', 0.5)
  const roll: Span = [h6.from - 0.1, h6.from + (pauseStart('h6', 0) ?? 1.3) + 0.25]
  // ── The question.
  const h7 = say('h7', 1.0)
  const ask: [number, number] = [h7.from - 0.15, h7.from + (h7.to - h7.from) * 0.45]
  // ── The same hall, with Assisa. Mama Kehinde walks up, and says it.
  const lift = t
  const h8 = say('h8', 0.3)
  const wetin = say('wetin', 0.45)
  const story = t
  t += 1.5
  const h9 = say('h9', 0.2)
  // The form fills while he says it: name, account, the right box, the amount, her words.
  const f0 = h9.from + 0.5
  const fill = {
    name: [f0, f0 + 0.5] as Span,
    account: [f0 + 0.55, f0 + 1.1] as Span,
    tick: [f0 + 1.15, f0 + 1.4] as Span,
    amount: [f0 + 1.45, f0 + 1.75] as Span,
    words: [f0 + 1.8, Math.max(f0 + 2.6, h9.to)] as Span,
  }
  t = Math.max(t, fill.words[1] + 0.25)
  const correct = say('correct', 0.25)
  const yes = t
  const confirmed = yes + 0.75
  t = confirmed + 0.7
  // ── Two more, quickly; then what reaches Amaka.
  const h10 = say('h10', 1.1)
  const bello2 = h10.from + (pauseEnd('h10', 0) ?? (h10.to - h10.from) * 0.5 + 0.2) - 0.2
  const h11 = say('h11', 0.25)
  const rows = [h11.from + 0.5, h11.from + 0.95, h11.from + 1.4]
  const h12 = say('h12', 0.5)
  // ── Later; and the close.
  // (A beat after he finishes, so the message on her phone can be read.)
  const h13 = say('h13', 1.5)
  const notify = h13.from + (pauseEnd('h13', 1) ?? (h13.to - h13.from) * 0.7) - 0.1
  const h14 = say('h14', 0.2)
  const tags: [number, number] = [h14.from + (pauseEnd('h14', 0) ?? (h14.to - h14.from) * 0.3) - 0.12, h14.from + (pauseEnd('h14', 1) ?? (h14.to - h14.from) * 0.58) - 0.12]
  const pill = h14.to + 0.2
  const end = pill + 2.3

  /** Where each picture begins; it runs until the next one. */
  const at = {
    hall: 0,
    kehinde: h2.from - 0.2,
    bello: h3.from - 0.2,
    ngozi: h4.from - 0.2,
    amaka: h5.from - 0.2,
    late: h6.from - 0.25,
    walk: lift - 0.15,
    speak: wetin.from - 0.35,
    form: h9.from + 0.15,
    ngozi2: h10.from - 0.25,
    bello2,
    desk: h11.from - 0.25,
    shop: h13.from - 0.25,
    close: h14.from - 0.35,
  }
  const BELOW: Spot = { tag: [56, 1264], say: [56, 1404] }
  return {
    id: 'hands',
    end,
    script: SCRIPT,
    narration: [h1, h2, h3, h4, h5, h6, h7, h8, h9, h10, h11, h12, h13, h14],
    assisa: [wetin, correct],
    big: ['h7', 'h14'],
    shots: [
      shot('hall', 'hall', at.hall, 'before'),
      shot('kehinde', 'kehinde', at.kehinde, 'before'),
      shot('bello', 'bello', at.bello, 'before'),
      shot('ngozi', 'ngozi', at.ngozi, 'before'),
      shot('amaka', 'amaka', at.amaka, 'before'),
      // 10:40: the same hall, pulling back; the question is asked over it.
      shot('late', 'hallStill', at.late, 'late'),
      shot('walk', 'walk', at.walk, 'after'),
      shot('speak', 'speak', at.speak, 'after'),
      shot('form', 'speakStill', at.form, 'after', true),
      shot('ngozi2', 'ngoziSpeaks', at.ngozi2, 'after'),
      shot('bello2', 'belloStill', at.bello2, 'after'),
      shot('desk', 'desk', at.desk, 'after'),
      shot('shop', 'shop', at.shop, 'after'),
      shot('close', 'hallStill', at.close, 'after', true),
    ],
    // 9:12 as the film opens, run on to 10:40, back to 9:12 for the same morning with Assisa, then
    // 9:13 as she speaks, 9:14 as she confirms, 9:15 as it reaches customer care; then another day.
    clock: (now) => {
      if (now >= at.shop) return { day: 'WED', text: '2:30' }
      const minutes = now < lift - 0.15 ? runOn(now, roll, 552, 640) : now < at.speak ? 552 : now < at.form ? 553 : now < at.desk ? 554 : 555
      return { day: 'MON', text: clockFace(minutes), amber: minutes > 600 }
    },
    clockOut: at.close,
    facts: [
      { text: ['40 people', 'every desk busy'], from: h1.from + 1.4, to: at.kehinde - 0.1 },
      { text: ['38', 'still waiting'], from: h5.from + 0.9, to: at.late - 0.1 },
      { text: ['11 served', '29 still waiting'], from: roll[1], to: ask[0] - 0.1 },
    ],
    people: [
      { shot: 'kehinde', at: h2.from, name: 'Mama Kehinde', role: 'TRADER · A047', say: '“I don lock my shop come here”', wide: { tag: [110, 690], say: [110, 540] }, tall: BELOW },
      { shot: 'bello', at: h3.from, name: 'Baba Bello', role: 'RETIRED · A044', say: '“Abeg, help me read this one”', wide: { tag: [1250, 150], say: [1250, 300] }, tall: BELOW },
      { shot: 'ngozi', at: h4.from, name: 'Ngozi', role: 'ON HER BREAK · A041', say: '“Na thirty minutes I get”', wide: { tag: [110, 690], say: [110, 540] }, tall: BELOW },
      { shot: 'amaka', at: h5.from, name: 'Amaka', role: 'CUSTOMER SERVICE', wide: { tag: [1340, 660] }, tall: BELOW },
      { shot: 'walk', at: h8.from, name: 'Mama Kehinde', role: 'TELLS ASSISA', wide: { tag: [110, 700] }, tall: BELOW },
      { shot: 'speak', at: at.speak + 0.3, name: 'Mama Kehinde', role: 'SAYS IT, IN HER OWN WORDS', say: `“${WORDS.story}”`, said: true, sayAt: story, wide: { tag: [80, 620], say: [80, 790] }, tall: BELOW },
      { shot: 'ngozi2', at: at.ngozi2 + 0.25, name: 'Ngozi', role: 'SAYS IT', say: '“I no know this debit. I no do am.”', said: true, sayAt: at.ngozi2 + 0.5, wide: { tag: [80, 620], say: [700, 800] }, tall: BELOW },
      { shot: 'bello2', at: at.bello2 + 0.25, name: 'Baba Bello', role: 'SAYS IT · NOTHING TO READ', say: '“Dem debit me two times”', said: true, sayAt: at.bello2 + 0.45, wide: { tag: [1250, 150], say: [1250, 300] }, tall: BELOW },
      { shot: 'desk', at: h11.from, name: 'Amaka', role: 'READS EACH ONE ONCE', wide: { tag: [90, 770] }, tall: { tag: [56, 1100] } },
      { shot: 'shop', at: h13.from, name: 'Mama Kehinde', role: 'AT HER SHOP · WEDNESDAY', wide: { tag: [1440, 150] }, tall: { tag: [56, 1100] } },
    ],
    headlines: [{ lines: WORDS.ask, at: ask, until: lift }],
    screens: [
      { shot: 'speak', quad: TABLET.speak.quad, words: WORDS.wetin, live: true, line: { from: TABLET.speak.mic, to: TABLET.speak.ear, at: story - 0.1 } },
      { shot: 'ngozi2', quad: TABLET.ngoziSpeaks.quad, words: WORDS.wetin, line: { from: TABLET.ngoziSpeaks.mic, to: TABLET.ngoziSpeaks.ear, at: at.ngozi2 + 0.3 } },
    ],
    form: { shot: 'form', fill, ask: correct.from, yes, confirmed, story: WORDS.story, details: WORDS.details },
    care: {
      shot: 'desk',
      land: h11.from + 0.15,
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
        // Each person's name, and what they would say.
        ...[h2, h3, h4, h5].map((l) => cue(l.from + 0.1, 'pop.wav', 0.3)),
        // 10:40: the clock ticks on.
        ...Array.from({ length: 8 }, (_, i) => cue(roll[0] + ((i + 0.5) * (roll[1] - roll[0])) / 8, i % 2 ? 'tick-low.wav' : 'tick.wav', 0.3)),
        // The question; the same hall, with Assisa.
        cue(ask[1], 'glimmer.wav', 0.28),
        cue(lift - 1.3, 'riser.wav', 0.2),
        cue(lift, 'impact-soft.wav', 0.42),
        // She says it; the form fills itself.
        cue(story, 'pop.wav', 0.38),
        cue(fill.name[0], 'mixkit-sfx-2367.mp3', 0.4, 0.5),
        ...Array.from({ length: 5 }, (_, i) => cue(fill.account[0] + (i + 0.5) * 0.11, i % 2 ? 'tick-low.wav' : 'tick.wav', 0.32)),
        cue(fill.tick[0], 'swish-thin.wav', 0.24),
        cue(fill.amount[0], 'tick.wav', 0.3),
        cue(fill.words[0], 'mixkit-sfx-2367.mp3', 0.4, 0.8),
        cue(yes, 'pop.wav', 0.38),
        cue(confirmed - 0.15, 'mixkit-sfx-2867.mp3', 0.4),
        // What reaches Amaka; later, the bank reaches them.
        ...rows.map((r) => cue(r, 'pop.wav', 0.34)),
        cue(notify, 'chime.wav', 0.42),
        // The close.
        cue(h14.from, 'impact-soft.wav', 0.46),
        cue(h14.from + 0.02, 'glimmer.wav', 0.28),
        cue(pill, 'pop.wav', 0.34),
      ],
    },
  }
}

export const HANDS = build()
