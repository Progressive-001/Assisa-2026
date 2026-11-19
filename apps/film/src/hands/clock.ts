// "Not enough hands": the one clock, and the script. This film is told with people: a full bank
// hall on a Monday, three customers who are each losing something by waiting, and the officer behind
// the glass who has one pair of hands. Then each of them says what happened, to Assisa.
//
// Like the first film, everything is laid out from the real length of the recorded lines
// (scripts/record-voice.mjs → scripts/voice-levels.mjs → film/voice.json); a line that isn't recorded
// yet is given a fair guess from its number of words, so the film can be watched before recording.
import voiceData from '../film/voice.json'

export const FPS = 30

/** The narrator's words. They are also the captions, so the film works with the sound off. */
export const SCRIPT = {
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
  h14: 'Assisa. Say it. Don’t write it.',
} as const

export type NarratorId = keyof typeof SCRIPT
export type AssisaId = 'wetin' | 'correct'
export type VoiceId = NarratorId | AssisaId

type VoiceInfo = { seconds: number; from: number; to: number; pauses: number[][]; gain?: number; levels: number[] }
/** What has been recorded and measured so far (Assisa's two lines are shared with the first film). */
export const VOICE = voiceData as unknown as Partial<Record<VoiceId, VoiceInfo>>

function length(id: VoiceId): number {
  const measured = VOICE[id]
  if (measured) return measured.to
  const words = (SCRIPT[id as NarratorId] ?? '').split(/[\s-]+/).filter(Boolean).length
  return 0.45 + words * 0.34
}

/** The same track as the first film; the bar where the whole band returns lands on `T.lift`. */
export const MUSIC = { file: 'audio/mixkit-music-1084.mp3', liftAt: 45.94 }

/** The words on screen that are not the narrator's. What people say is written as they say it. */
export const WORDS = {
  ask: ['What if they could', 'just say it?'],
  tablet: { wetin: 'Wetin happen?', correct: 'Is this correct?' } satisfies Record<AssisaId, string>,
  story: 'I send ₦50,000 give my brother yesterday. The money no enter.',
  yes: 'Yes, that’s correct',
  ngozi: 'I no know this debit. I no do am.',
  form: { name: 'Kehinde Ogundeyi', account: '0123456789', amount: '₦50,000' },
  tag: ['Say it', 'Don’t write it'],
} as const

export type Line = { id: VoiceId; from: number; to: number }

/** When the narrator starts speaking again after the `n`th pause in a line (seconds into the line), once it is recorded. */
const after = (id: VoiceId, n: number): number | undefined => VOICE[id]?.pauses[n]?.[1]
type Span = [number, number]

function build() {
  let t = 0.6
  const say = (id: VoiceId, gap = 0.3): Line => {
    const from = t
    const to = from + length(id)
    t = to + gap
    return { id, from, to }
  }
  // ── The hall as it is.
  const h1 = say('h1')
  const h2 = say('h2')
  const h3 = say('h3')
  const h4 = say('h4')
  const h5 = say('h5', 0.4)
  // ── 10:40. Nobody is slow; there are not enough hands.
  const h6 = say('h6', 0.5)
  const roll: Span = [h6.from - 0.1, h6.from + (VOICE.h6?.pauses[0]?.[0] ?? 1.3) + 0.25]
  // ── The question.
  const h7 = say('h7', 1.0)
  const ask1 = h7.from - 0.15
  const ask2 = h7.from + (h7.to - h7.from) * 0.45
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
  const bello2 = h10.from + (after('h10', 0) ?? (h10.to - h10.from) * 0.5 + 0.2) - 0.2
  const h11 = say('h11', 0.25)
  const cards = [h11.from + 0.5, h11.from + 0.95, h11.from + 1.4]
  const h12 = say('h12', 0.5)
  // ── Later; and the close.
  const h13 = say('h13', 0.5)
  const notify = h13.from + (after('h13', 1) ?? (h13.to - h13.from) * 0.7) - 0.1
  const h14 = say('h14', 0.2)
  const tag1 = h14.from + (after('h14', 0) ?? (h14.to - h14.from) * 0.3) - 0.12
  const tag2 = h14.from + (after('h14', 1) ?? (h14.to - h14.from) * 0.58) - 0.12
  const pill = h14.to + 0.2
  const end = pill + 2.3

  /** Where each picture begins; it runs until the next one. */
  const shots = {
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
    end,
  }
  return { h1, h2, h3, h4, h5, h6, h7, h8, h9, h10, h11, h12, h13, h14, wetin, correct, roll, ask1, ask2, lift, story, fill, yes, confirmed, cards, notify, tag1, tag2, pill, end, shots }
}

/** Every moment of the film, in seconds. */
export const T = build()

export const NARRATION: Line[] = [T.h1, T.h2, T.h3, T.h4, T.h5, T.h6, T.h7, T.h8, T.h9, T.h10, T.h11, T.h12, T.h13, T.h14]
export const ASSISA: Line[] = [T.wetin, T.correct]
export const LINES: Line[] = [...NARRATION, ...ASSISA]
export const DURATION = Math.ceil(T.end * FPS)

/** How loud Assisa's voice is at `t` (0 → 1), from her real recording; 0 when she isn't speaking. */
export function voiceLevel(t: number): number {
  for (const l of ASSISA) {
    const v = VOICE[l.id]
    if (v && t >= l.from && t < l.from + v.seconds) return v.levels[Math.floor((t - l.from) * FPS)] ?? 0
  }
  return 0
}

const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x))
/**
 * The time on the clock in the corner, in minutes since midnight: 9:12 as the film opens, run on to
 * 10:40 as the narrator says it, back to 9:12 for the same morning with Assisa, then 9:13 as she
 * speaks, 9:14 as she confirms and 9:15 as it reaches customer care.
 */
export function minutesAt(t: number): number {
  if (t < T.lift - 0.15) return 552 + 88 * ease(Math.min(1, Math.max(0, (t - T.roll[0]) / (T.roll[1] - T.roll[0]))))
  if (t < T.shots.speak) return 552
  if (t < T.shots.form) return 553
  if (t < T.shots.desk) return 554
  return 555
}
export const clockFace = (minutes: number) => `${Math.floor(minutes / 60)}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`

/** A sound for the moves that matter, kept soft: the story is told by the voices. */
export type Cue = { at: number; file: string; gain: number; len?: number }
const cue = (at: number, name: string, gain: number, len?: number): Cue => ({ at: Math.max(0, at), file: `audio/sfx/${name}`, gain, len })
export const CUES: Cue[] = [
  // Each person's name, and what they would say.
  ...[T.h2, T.h3, T.h4, T.h5].map((l) => cue(l.from + 0.1, 'pop.wav', 0.3)),
  // 10:40: the clock ticks on.
  ...Array.from({ length: 8 }, (_, i) => cue(T.roll[0] + ((i + 0.5) * (T.roll[1] - T.roll[0])) / 8, i % 2 ? 'tick-low.wav' : 'tick.wav', 0.3)),
  // The question; the same hall, with Assisa.
  cue(T.ask2, 'glimmer.wav', 0.28),
  cue(T.lift - 1.3, 'riser.wav', 0.2),
  cue(T.lift, 'impact-soft.wav', 0.42),
  // She says it; the form fills itself.
  cue(T.story, 'pop.wav', 0.38),
  cue(T.fill.name[0], 'mixkit-sfx-2367.mp3', 0.4, 0.5),
  ...Array.from({ length: 5 }, (_, i) => cue(T.fill.account[0] + (i + 0.5) * 0.11, i % 2 ? 'tick-low.wav' : 'tick.wav', 0.32)),
  cue(T.fill.tick[0], 'swish-thin.wav', 0.24),
  cue(T.fill.amount[0], 'tick.wav', 0.3),
  cue(T.fill.words[0], 'mixkit-sfx-2367.mp3', 0.4, 0.8),
  cue(T.yes, 'pop.wav', 0.38),
  cue(T.confirmed - 0.15, 'mixkit-sfx-2867.mp3', 0.4),
  // What reaches Amaka; later, the bank reaches them.
  ...T.cards.map((c) => cue(c, 'pop.wav', 0.34)),
  cue(T.notify, 'chime.wav', 0.42),
  // The close.
  cue(T.h14.from, 'impact-soft.wav', 0.46),
  cue(T.h14.from + 0.02, 'glimmer.wav', 0.28),
  cue(T.pill, 'pop.wav', 0.34),
]
