// The film's one clock. Every moment of "Say it" is here, in seconds, and the picture, the light,
// the voice and the sound effects all read it, so a sound always lands on its frame.
//
// The method: Assisa's lines are recorded first (scripts/record-voice.mjs), measured
// (scripts/voice-levels.mjs → voice.json), and the conversation is laid out from their real lengths.
// The cuts before and after it sit on the music's beat. Re-record a line, or change the music, and
// the whole film re-times itself from here.
import voiceData from './voice.json'

export const FPS = 30
/** The stage every scene is composed on (16:9). */
export const W = 1920
export const H = 1080

export type VoiceId = 'name' | 'account' | 'wetin' | 'confirm' | 'correct'
type VoiceInfo = { seconds: number; from: number; to: number; pauses: number[][]; levels: number[] }
export const VOICE = voiceData as Record<VoiceId, VoiceInfo>

/**
 * The music, and its grid (measured with scripts/beat.mjs: 115.04 beats a minute). The track thins out
 * for two bars and then the whole band comes back, twice: at 45.94 s and, 40 beats later, at 70.97 s.
 * The film is laid on it so the first return is the moment Assisa arrives (`liftAt`), the second
 * thinning is her mark landing, and the second return is the light coming home.
 */
export const MUSIC = { file: 'audio/mixkit-music-1084.mp3', bpm: 115.04, liftAt: 45.94 }
export const BEAT = 60 / MUSIC.bpm

/** The words on screen. Headlines carry no full stop; what Assisa and the customer say is as they say it. */
export const WORDS = {
  screens: ['Which box?', 'Abeg, borrow me your biro', 'Please, help me fill this one'],
  ask: ['What if you could', 'just say it?'],
  tablet: {
    name: 'May I know your name, please?',
    account: 'Thank you, Kehinde. And your account number?',
    wetin: 'Wetin happen?',
    confirm: 'No wahala. Make I confirm.',
    correct: 'Is this correct?',
  } satisfies Record<VoiceId, string>,
  said: {
    name: 'Kehinde Ogundeyi',
    account: '0123456789',
    story: 'I send ₦50,000 give my brother yesterday. The money no enter.',
    yes: 'Yes, that’s correct',
  },
  amount: '₦50,000',
  tag: ['Say it', 'Don’t write it'],
} as const

export type SaidId = keyof typeof WORDS.said

/** One of the customer's answers: the words pop up, the light runs under them, carries them over, and writes. */
export type Answer = { pop: number; run: [number, number]; write: [number, number]; gone: number }
/** One of Assisa's lines: when her voice starts and stops. */
export type Line = { id: VoiceId; from: number; to: number }

function build() {
  // The lift: the moment Assisa arrives, on the bar where the music opens up. Everything before it
  // counts back from here in beats; the conversation after it runs on her voice.
  const lift = 16 * BEAT + 0.36
  const beat = (n: number) => lift + n * BEAT

  // The opening: a pen, unsure, writes in the wrong box and scratches it out.
  const hover: [number, number] = [0, 0.4]
  const stray: [number, number] = [0.4, 0.56]
  const scribble: [number, number] = [0.6, 1.04]
  // Three screens of real hands, each landing on a beat.
  const screens = [beat(-14), beat(-12), beat(-10)]
  // The music thins out here, for the two bars of the turn.
  const out = beat(-8)
  // The turn: the light takes the ink back off the paper, lies flat, and becomes a voice.
  const erase: [number, number] = [out + 0.42, out + 0.86]
  const wipe: [number, number] = [out + 0.86, out + 1.1]
  const ask1 = beat(-5)
  const flat: [number, number] = [beat(-5) + 0.1, beat(-5) + 0.46]
  const ask2 = beat(-3)
  const wave: [number, number] = [beat(-3) + 0.12, lift - 0.42]
  const gather: [number, number] = [lift - 0.42, lift - 0.04]

  // The conversation, from the lines' real lengths.
  let t = lift + 0.3
  const line = (id: VoiceId): Line => {
    const from = t
    t = from + VOICE[id].to
    return { id, from, to: t }
  }
  const answer = (run: number, write: number): Answer => {
    const pop = t + 0.1
    const r0 = pop + 0.16
    const w0 = r0 + run + 0.3
    t = w0 + write
    return { pop, run: [r0, r0 + run], write: [w0, t], gone: t + 0.05 }
  }
  const askName = line('name')
  const sayName = answer(0.42, 0.7)
  t += 0.05
  const askAccount = line('account')
  const sayAccount = answer(0.36, 0.9)
  t += 0.05
  const askStory = line('wetin')
  const sayStory = answer(0.66, 1.75)
  // Inside the story's writing: the tick, the amount, then her own words.
  const [s0] = sayStory.write
  const tick: [number, number] = [s0, s0 + 0.3]
  const amount: [number, number] = [s0 + 0.42, s0 + 0.78]
  const story: [number, number] = [s0 + 0.9, s0 + 1.75]
  t += 0.05
  const confirm = line('confirm')
  // She reads it back: the light runs down the form while she says "Make I confirm."
  const scan: [number, number] = [confirm.from + 0.72, confirm.to + 0.05]
  t += 0.12
  const correct = line('correct')
  const sayYes = answer(0.3, 0.36)
  const checked = t

  // Behind the counter: the form reaches staff, one tap approves, the customer gets a ticket.
  const desk = checked + 0.85
  const route: [number, number] = [desk + 0.05, desk + 0.5]
  const card = desk + 0.5
  const tap = card + 0.85
  const approved = tap + 0.14
  const ticket = tap + 0.5
  const clear = ticket + 1.0

  // The close, on the beat: the light draws Assisa's mark, writes her name, and comes home.
  // The ticket's own outline shrinks into the frame of Assisa's mark, which lands on the beat.
  const logo = lift + Math.ceil((clear + 0.45 - lift) / BEAT) * BEAT
  const morph: [number, number] = [clear - 0.15, logo - 0.05]
  const word: [number, number] = [logo + 0.12, logo + 0.5]
  const tag1 = logo + BEAT
  const tag2 = logo + 2 * BEAT
  const under: [number, number] = [tag2 + 0.22, tag2 + 0.6]
  const pill = logo + 4 * BEAT
  // Eight beats after the mark lands, the band comes back: that is the light coming home.
  const land = logo + 8 * BEAT
  const spiral: [number, number] = [land - 1.05, land]
  const end = land + 1.3

  return {
    hover, stray, scribble, screens, out, erase, wipe, ask1, flat, ask2, wave, gather, lift,
    askName, sayName, askAccount, sayAccount, askStory, sayStory, tick, amount, story, confirm, scan, correct, sayYes, checked,
    desk, route, card, tap, approved, ticket, clear, logo, morph, word, tag1, tag2, under, pill, spiral, land, end,
  }
}

export const T = build()
export const LINES: Line[] = [T.askName, T.askAccount, T.askStory, T.confirm, T.correct]
export const DURATION = Math.ceil(T.end * FPS)

/** How loud Assisa's voice is at `t` (0 → 1), from her real recording; 0 when she isn't speaking. */
export function voiceLevel(t: number): number {
  for (const l of LINES) {
    if (t >= l.from && t < l.from + VOICE[l.id].seconds) return VOICE[l.id].levels[Math.floor((t - l.from) * FPS)] ?? 0
  }
  return 0
}

/** The line Assisa is on at `t` (the last one she began). */
export const lineAt = (t: number): Line | undefined => LINES.filter((l) => t >= l.from - 0.05).pop()

/**
 * Every visible move has a sound. `at`: when it starts; `gain`: its level in the mix; `len`: how
 * long it plays before it is faded (the whole file if left out). `real`: a recording to use instead
 * when it is on this computer (pen and paper sound truer recorded than made).
 */
export type Cue = { at: number; file: string; gain: number; len?: number; real?: { file: string; gain: number } }
const cue = (at: number, name: string, gain: number, len?: number, real?: [string, number]): Cue => ({
  at: Math.max(0, at),
  file: `audio/sfx/${name}.wav`,
  gain,
  len,
  real: real && { file: `audio/sfx/${real[0]}.mp3`, gain: real[1] },
})
const PEN: [string, number] = ['mixkit-sfx-2367', 0.6]
const SCRIBBLE: [string, number] = ['mixkit-sfx-2369', 0.8]
const SHEET: [string, number] = ['mixkit-sfx-1530', 0.3]
const DONE: [string, number] = ['mixkit-sfx-2867', 0.3]

export const CUES: Cue[] = [
  // The pen: a digit in the wrong box, then scratched out.
  cue(T.stray[0], 'tick-low', 0.5),
  cue(T.scribble[0] - 0.1, 'scratch', 0.8, 0.62, SCRIBBLE),
  // The light leaves the paper and draws the first screen; each screen lands on its beat.
  cue(T.screens[0] - 0.3, 'swish-thin', 0.5),
  cue(T.screens[0], 'impact-soft', 0.6),
  cue(T.screens[0] + 0.28, 'swish-thin', 0.22),
  cue(T.screens[1] - 0.3, 'whoosh-soft', 0.45),
  cue(T.screens[1], 'sub-accent', 0.3),
  cue(T.screens[1] + 0.28, 'swish-thin', 0.22),
  cue(T.screens[2] - 0.3, 'whoosh-soft', 0.45),
  cue(T.screens[2], 'sub-accent', 0.3),
  cue(T.screens[2] + 0.28, 'swish-thin', 0.22),
  // The turn: the screens leave, the ink comes off the paper, the line becomes a voice.
  cue(T.out - 0.6, 'whoosh-long', 0.5),
  cue(T.erase[0] - 0.2, 'paper', 0.5, 0.9, SHEET),
  cue(T.flat[0], 'swish-thin', 0.4),
  cue(T.ask2, 'glimmer', 0.4),
  cue(T.lift - 1.37, 'riser', 0.45),
  cue(T.lift, 'impact-soft', 0.8),
  cue(T.lift + 0.02, 'glimmer', 0.3),
  // Each answer: the words pop up, the light carries them, the pen writes.
  ...[T.sayName, T.sayAccount, T.sayStory, T.sayYes].flatMap((a) => [cue(a.pop, 'pop', 0.5), cue(a.run[0], 'swish-thin', 0.25), cue(a.run[1] + 0.02, 'whoosh-soft', 0.22)]),
  cue(T.sayName.write[0], 'write', 0.55, 0.78, PEN),
  ...Array.from({ length: 10 }, (_, i) => cue(T.sayAccount.write[0] + (i + 0.5) * ((T.sayAccount.write[1] - T.sayAccount.write[0]) / 10), i % 2 ? 'tick-low' : 'tick', 0.5)),
  cue(T.tick[0], 'swish-thin', 0.3),
  cue(T.amount[0], 'tick', 0.4),
  cue(T.story[0], 'write', 0.55, 0.92, PEN),
  // The read-back: a tick as the light passes each answer.
  ...[0.06, 0.3, 0.54, 0.76, 0.94].map((p, i) => cue(T.scan[0] + p * (T.scan[1] - T.scan[0]), i % 2 ? 'tick-low' : 'tick', 0.3)),
  cue(T.checked - 0.3, 'swish-thin', 0.3),
  cue(T.checked - 0.2, 'chime', 0.5, undefined, DONE),
  // Behind the counter.
  cue(T.desk - 0.25, 'whoosh-soft', 0.4),
  cue(T.card, 'sub-accent', 0.3),
  cue(T.tap, 'tap', 0.7),
  cue(T.approved, 'pop', 0.45),
  cue(T.ticket, 'pop', 0.5),
  // The close.
  cue(T.morph[0], 'whoosh-soft', 0.4),
  cue(T.logo - 1.37, 'riser', 0.3),
  cue(T.logo, 'impact-soft', 0.9),
  cue(T.logo + 0.02, 'glimmer', 0.4),
  cue(T.word[0], 'swish-thin', 0.3),
  cue(T.tag1, 'tick-low', 0.35),
  cue(T.tag2, 'tick', 0.35),
  cue(T.under[0], 'swish-thin', 0.25),
  cue(T.pill, 'pop', 0.45),
  cue(T.spiral[0] - 0.1, 'whoosh-long', 0.4),
  cue(T.land, 'chime', 0.7),
  cue(T.land + 0.02, 'glimmer', 0.3),
]
