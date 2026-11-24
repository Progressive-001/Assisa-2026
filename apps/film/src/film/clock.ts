// The film's one clock, and its script. Every moment of the story is here, in seconds, and the
// picture, the line, the voices and the sound effects all read it, so a sound always lands on its
// frame.
//
// The method: the voices come first. The narrator's lines and Assisa's lines are recorded
// (scripts/record-voice.mjs), measured (scripts/voice-levels.mjs → voice.json), and the whole film is
// laid out from their real lengths. A line that isn't recorded yet is given a fair guess from its
// number of words, so the film can be built and watched (with the words on screen) before any
// recording; record or re-record a line, measure again, and the film re-times itself from here.
import voiceData from './voice.json'

export const FPS = 30

/** The story the narrator tells. One customer, one Monday morning, told twice. */
export const SCRIPT = {
  n1: 'Monday, nine-twelve. Kehinde sent money that never arrived.',
  n2: 'At the bank, twenty-three people are ahead of her.',
  n3: 'The form? She’s not sure which box is which. And she has no pen.',
  n4: 'Ten-forty. Still waiting.',
  n5: 'What if she could just say it?',
  n6: 'Same Monday. This time, she tells Assisa.',
  n7: 'In her own words. The form fills itself.',
  n8: 'By nine-fifteen, it’s with customer care: complete, and ready to review.',
  n9: 'She takes her ticket, and goes on with her day.',
  n10: 'When the bank has looked into it, they reach her.',
  n11: 'Assisa. You talk. We take it down.',
} as const

export type NarratorId = keyof typeof SCRIPT
export type AssisaId = 'wetin' | 'correct'
export type VoiceId = NarratorId | AssisaId

type VoiceInfo = { seconds: number; from: number; to: number; pauses: number[][]; gain?: number; levels: number[] }
/** What has been recorded and measured so far. */
export const VOICE = voiceData as Partial<Record<VoiceId, VoiceInfo>>

/** How long a line takes to say: measured if it is recorded, a fair guess from its words if not. */
function length(id: VoiceId): number {
  const measured = VOICE[id]
  if (measured) return measured.to
  const words = (SCRIPT[id as NarratorId] ?? '').split(/[\s-]+/).filter(Boolean).length
  return 0.45 + words * 0.34
}

/**
 * The music, and its grid (measured with scripts/beat.mjs: 115.04 beats a minute). The track thins out
 * for two bars and then the whole band comes back at 45.94 s: the thin bars fall under "Still
 * waiting" and the question, and the band's return is the moment Assisa arrives (`liftAt`).
 */
export const MUSIC = { file: 'audio/mixkit-music-1084.mp3', bpm: 115.04, liftAt: 45.94 }

/** The words on screen. Headlines carry no full stop; what Assisa and the customer say is as they say it. */
export const WORDS = {
  screens: ['Which box?', 'Abeg, borrow me your biro', 'Please, help me fill this one'],
  ask: ['What if she could', 'just say it?'],
  tablet: { wetin: 'Wetin happen?', correct: 'Is this correct?' } satisfies Record<AssisaId, string>,
  said: {
    story: 'I send ₦50,000 give my brother yesterday. The money no enter.',
    yes: 'Yes, that’s correct',
  },
  form: { name: 'Kehinde Ogundeyi', account: '0123456789', amount: '₦50,000' },
  tag: ['You talk', 'We take it down'],
} as const

export type SaidId = keyof typeof WORDS.said

/** Something the customer says: the words pop up, the line runs under them, carries them over, and writes. */
export type Answer = { pop: number; run: [number, number]; write: [number, number]; gone: number }
/** A spoken line: whose it is, and when the voice starts and stops. */
export type Line = { id: VoiceId; from: number; to: number }
type Span = [number, number]

function build() {
  let t = 0.5
  const say = (id: VoiceId, gap = 0.3): Line => {
    const from = t
    const to = from + length(id)
    t = to + gap
    return { id, from, to }
  }

  // ── 9:12. The problem: a transfer that never arrived.
  const n1 = say('n1')
  const slip: Span = [n1.from + 0.9, n1.to + 0.2]

  // ── The bank: a number, a board, a queue.
  const n2 = say('n2')
  const queue = n2.from + 0.1
  const count: Span = [n2.from + 1.3, n2.to - 0.1]

  // ── The form: the pen is unsure, writes in the wrong box, scratches it out; then real hands.
  const n3 = say('n3')
  const hover: Span = [n3.from - 0.2, n3.from + 0.2]
  const stray: Span = [n3.from + 0.2, n3.from + 0.36]
  const scribble: Span = [n3.from + 0.4, n3.from + 0.84]
  const step = Math.max(1, (n3.to - n3.from - 1.2) / 3)
  const screens = [n3.from + 1.3, n3.from + 1.3 + step, n3.from + 1.3 + 2 * step]
  const out = screens[2] + step
  t = Math.max(t, out + 0.15)

  // ── 10:40. Still waiting: the clock runs, the board barely moves.
  const n4 = say('n4')
  // The clock lands on 10:40 as he finishes saying it, and stands there through "Still waiting".
  const roll: Span = [n4.from - 0.1, n4.from + 1.6]
  t = Math.max(t, roll[1] + 0.35)

  // ── The question. The line lies flat, becomes a voice, and the morning winds back to 9:12.
  const n5 = say('n5', 0)
  const ask1 = n5.from - 0.1
  const flat: Span = [n5.from + 0.05, n5.from + 0.41]
  const ask2 = n5.from + (n5.to - n5.from) * 0.42
  const wave: Span = [ask2 + 0.12, n5.to + 0.6]
  const rewind: Span = [n5.from + 0.5, n5.to + 0.7]
  const gather: Span = [wave[1], wave[1] + 0.38]
  const lift = gather[1] + 0.04

  // ── The same Monday, with Assisa. She asks; Kehinde says it; the form fills itself.
  t = lift + 0.3
  const n6 = say('n6', 0.2)
  const wetin = say('wetin', 0)
  const pop = t + 0.1
  const run: Span = [pop + 0.16, pop + 0.76]
  t = pop + 0.35
  const n7 = say('n7', 0.2)
  const f0 = run[1] + 0.3
  const name: Span = [f0, f0 + 0.5]
  const account: Span = [f0 + 0.52, f0 + 1.07]
  const tick: Span = [f0 + 1.12, f0 + 1.37]
  const amount: Span = [f0 + 1.42, f0 + 1.72]
  const story: Span = [f0 + 1.78, f0 + 2.55]
  const sayStory: Answer = { pop, run, write: [f0, story[1]], gone: story[1] + 0.3 }
  t = Math.max(t, story[1] + 0.2)
  const correct = say('correct', 0)
  const yes = t + 0.1
  const sayYes: Answer = { pop: yes, run: [yes + 0.16, yes + 0.46], write: [yes + 0.76, yes + 1.12], gone: yes + 1.17 }
  const checked = sayYes.write[1]

  // ── 9:15. It is with customer care; she takes her ticket and goes.
  t = checked + 0.45
  const n8 = say('n8')
  const desk = checked + 0.8
  const route: Span = [desk + 0.05, desk + 0.5]
  const card = desk + 0.5
  const stamp = n8.from + 0.5
  const n9 = say('n9')
  const ticket = n9.from + 0.3
  t = Math.max(t, ticket + 1.4)

  // ── Later: the bank reaches her. The ticket's outline becomes a phone.
  const n10 = say('n10', 0.4)
  const clear = n10.from + 0.15
  const phone: Span = [n10.from - 0.1, n10.from + 0.6]
  const notify = Math.max(phone[1] + 0.45, n10.to - 0.75)
  t = Math.max(t, notify + 1.35)

  // ── The close: the phone's outline becomes the frame of Assisa's mark; the line comes home.
  const n11 = say('n11')
  const morph: Span = [n11.from - 0.75, n11.from - 0.05]
  const logo = n11.from
  const word: Span = [logo + 0.12, logo + 0.5]
  const tag1 = logo + 0.8
  const tag2 = logo + 1.4
  const under: Span = [tag2 + 0.22, tag2 + 0.6]
  const pill = Math.max(n11.to + 0.15, tag2 + 0.9)
  const spiral: Span = [pill + 0.35, pill + 1.3]
  const land = spiral[1]
  const end = land + 1.2

  return {
    n1, n2, n3, n4, n5, n6, n7, n8, n9, n10, n11, wetin, correct,
    slip, queue, count, hover, stray, scribble, screens, out, roll, ask1, flat, ask2, wave, rewind, gather, lift,
    name, account, tick, amount, story, sayStory, sayYes, checked,
    desk, route, card, stamp, ticket, clear, phone, notify, morph, logo, word, tag1, tag2, under, pill, spiral, land, end,
  }
}

export const T = build()
/** The narrator's lines, in order; and Assisa's. */
export const NARRATION: Line[] = [T.n1, T.n2, T.n3, T.n4, T.n5, T.n6, T.n7, T.n8, T.n9, T.n10, T.n11]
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

/** The line Assisa is on at `t` (the last one she began). */
export const lineAt = (t: number): Line | undefined => ASSISA.filter((l) => t >= l.from - 0.05).pop()

const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x))
const along = (t: number, [a, b]: Span) => ease(Math.min(1, Math.max(0, (t - a) / (b - a))))

/**
 * The time on the branch's clock at `t`, in minutes since midnight. 9:12 as she arrives; it runs to
 * 10:40 while she waits; the question winds it back to 9:12; with Assisa it is only 9:15.
 */
export function minutesAt(t: number): number {
  if (t < T.rewind[0]) return 552 + 88 * along(t, T.roll)
  if (t < T.lift) return 640 - 88 * along(t, T.rewind)
  return 552 + 3 * Math.min(1, Math.max(0, (t - T.lift) / (T.stamp - T.lift)))
}
/** "9:12", from minutes since midnight. */
export const clockFace = (minutes: number) => `${Math.floor(minutes / 60)}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`
/** The number the board is serving at `t`: A024 as she arrives (she holds A047); only A031 by 10:40. */
export const servingAt = (t: number) => 24 + Math.round(((minutesAt(Math.min(t, T.lift - 0.01)) - 552) / 88) * 7)

/**
 * Every visible move has a sound, kept soft: the story is told by the voices. `at`: when it starts;
 * `gain`: its level; `len`: how long it plays before it is faded (the whole file if left out).
 * `real`: a recording to use instead when it is on this computer.
 */
export type Cue = { at: number; file: string; gain: number; len?: number; real?: { file: string; gain: number } }
const cue = (at: number, name: string, gain: number, len?: number, real?: [string, number]): Cue => ({
  at: Math.max(0, at),
  file: `audio/sfx/${name}.wav`,
  gain,
  len,
  real: real && { file: `audio/sfx/${real[0]}.mp3`, gain: real[1] },
})
const PEN: [string, number] = ['mixkit-sfx-2367', 0.5]
const SCRIBBLE: [string, number] = ['mixkit-sfx-2369', 0.65]
const SHEET: [string, number] = ['mixkit-sfx-1530', 0.22]
const DONE: [string, number] = ['mixkit-sfx-2867', 0.25]

export const CUES: Cue[] = [
  // The transfer that never arrived; the bank's number and board.
  cue(T.slip[0] - 0.3, 'swish-thin', 0.3),
  cue(T.slip[0], 'pop', 0.35),
  cue(T.queue + 0.1, 'paper', 0.4, 0.8, SHEET),
  cue(T.queue + 0.45, 'tick-low', 0.3),
  // The pen: a digit in the wrong box, scratched out; then the screens of real hands.
  cue(T.stray[0], 'tick-low', 0.4),
  cue(T.scribble[0] - 0.1, 'scratch', 0.6, 0.62, SCRIBBLE),
  ...T.screens.map((s) => cue(s - 0.3, 'whoosh-soft', 0.3)),
  // The wait: the clock ticks on.
  ...Array.from({ length: 8 }, (_, i) => cue(T.roll[0] + ((i + 0.5) * (T.roll[1] - T.roll[0])) / 8, i % 2 ? 'tick-low' : 'tick', 0.32)),
  // The question; Assisa arrives.
  cue(T.flat[0], 'swish-thin', 0.3),
  cue(T.ask2, 'glimmer', 0.28),
  cue(T.lift - 1.37, 'riser', 0.22),
  cue(T.lift, 'impact-soft', 0.45),
  // She says it; the form fills itself.
  cue(T.sayStory.pop, 'pop', 0.4),
  cue(T.sayStory.run[1] + 0.02, 'whoosh-soft', 0.2),
  cue(T.name[0], 'write', 0.45, 0.5, PEN),
  ...Array.from({ length: 5 }, (_, i) => cue(T.account[0] + (i + 0.5) * ((T.account[1] - T.account[0]) / 5), i % 2 ? 'tick-low' : 'tick', 0.35)),
  cue(T.tick[0], 'swish-thin', 0.25),
  cue(T.amount[0], 'tick', 0.3),
  cue(T.story[0], 'write', 0.45, 0.78, PEN),
  cue(T.sayYes.pop, 'pop', 0.4),
  cue(T.checked - 0.2, 'chime', 0.4, undefined, DONE),
  // To customer care; her ticket.
  cue(T.desk - 0.2, 'whoosh-soft', 0.3),
  cue(T.card, 'pop', 0.35),
  cue(T.ticket, 'pop', 0.4),
  // Later: the bank reaches her.
  cue(T.phone[0], 'whoosh-soft', 0.28),
  cue(T.notify, 'chime', 0.45),
  // The close.
  cue(T.morph[0], 'whoosh-soft', 0.28),
  cue(T.logo, 'impact-soft', 0.5),
  cue(T.logo + 0.02, 'glimmer', 0.3),
  cue(T.word[0], 'swish-thin', 0.22),
  cue(T.pill, 'pop', 0.35),
  cue(T.spiral[0] - 0.1, 'whoosh-long', 0.25),
  cue(T.land, 'chime', 0.45),
]
