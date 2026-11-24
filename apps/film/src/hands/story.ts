// What a people-led film is made of. Each film (hands.ts, glass.ts) is one `Story`: its script, its
// pictures in order, and when everything drawn over them happens. The same picture layer, scenes and
// sound mix play any story, so a new film is a new story, not new code.
import type { ReactNode } from 'react'
import voiceData from '../film/voice.json'

export const FPS = 30
export type Shape = 'wide' | 'tall'
export type Span = [number, number]
/** A spoken line: which recording, and when the voice starts and stops. */
export type Line = { id: string; from: number; to: number }

type VoiceInfo = { seconds: number; from: number; to: number; pauses: number[][]; gain?: number; levels: number[] }
/** What has been recorded and measured so far (scripts/voice-levels.mjs). */
export const VOICE = voiceData as unknown as Record<string, VoiceInfo | undefined>

/** How long a line takes to say: measured if it is recorded, a fair guess from its words if not. */
export function lineLength(id: string, script: Record<string, string>): number {
  const measured = VOICE[id]
  if (measured) return measured.to
  const words = (script[id] ?? '').split(/[\s-]+/).filter(Boolean).length
  return 0.45 + words * 0.34
}
/** Seconds into a recorded line at which its `n`th pause begins, and at which the voice comes back. */
export const pauseStart = (id: string, n: number): number | undefined => VOICE[id]?.pauses[n]?.[0]
export const pauseEnd = (id: string, n: number): number | undefined => VOICE[id]?.pauses[n]?.[1]

/** The point of a picture the camera centres on (0–1 across and down), and how close it is (1 fills the frame). */
export type View = { fx: number; fy: number; s: number }
export type Clip = { file: string; w: number; h: number; len: number; from?: number }
export type Picture = { still: string; w: number; h: number; clip?: Clip; wide: [View, View]; tall: [View, View] }
/** A picture in a film: when it begins (it runs until the next), and how it is graded. */
export type Shot = Picture & { id: string; at: number; grade: 'before' | 'late' | 'after'; soft?: boolean }

export type Spot = { tag: [number, number]; say?: [number, number] }
/** Who someone is, and what they say: a name tag and a bubble over a shot. `said`: said to Assisa. */
export type Person = { shot: string; at: number; name: string; role: string; say?: string; said?: boolean; sayAt?: number; wide: Spot; tall: Spot }
export type Fact = { text: [string, string]; from: number; to: number }
/** Two lines of large type over a dimmed picture. */
export type Headline = { lines: [string, string]; at: [number, number]; until: number }
export type ClockFace = { day: string; text: string; amber?: boolean }
export type Cue = { at: number; file: string; gain: number; len?: number }
/** Assisa's screen on the tablet in a picture, and the line of a voice running to it (the picture's own pixels). */
export type OnScreen = { shot: string; quad: number[][]; words: string; live?: boolean; line: { from: [number, number]; to: [number, number]; at: number } }
export type Complaint = { title: string; who: string; amount: string }
/** What Assisa's screen asks, from a moment on. */
export type Ask = { at: number; words: string; sub?: string }
/** What the customer answers, and until when it stays on screen. `yes`: her confirmation. */
export type Says = { at: number; until: number; text: string; yes?: boolean }

export type Story = {
  id: string
  end: number
  script: Record<string, string>
  narration: Line[]
  assisa: Line[]
  /** Narrator lines that are shown in large type, so they need no caption. */
  big: string[]
  shots: Shot[]
  /** The clock in the corner, for a film that follows a morning. */
  clock?: (t: number) => ClockFace
  clockOut?: number
  facts: Fact[]
  people: Person[]
  headlines: Headline[]
  screens: OnScreen[]
  /** The customer says it and the form fills itself, beside Assisa's screen. */
  form: { shot: string; fill: Record<'name' | 'account' | 'tick' | 'amount' | 'words', Span>; asks: Ask[]; says: Says[]; yes: number; confirmed: number; story: string; details: { name: string; account: string; amount: string } }
  /** What reaches customer care. */
  care?: { shot: string; land: number; rows: number[]; complaints: Complaint[] }
  /** Later: the bank reaches the customer. */
  phone?: { shot: string; notify: number }
  close: { at: number; mark: number; tags: [number, number]; pill: number }
  sound: { lift: number; cues: Cue[] }
  /** Anything this film alone draws. */
  extra?: (p: { shape: Shape; t: number }) => ReactNode
}

/** The size of what plays for a shot: the clip's when there is one, so what is drawn on it lines up. */
export const playing = (s: Shot) => (s.clip ? { w: s.clip.w, h: s.clip.h } : { w: s.w, h: s.h })

/** When a shot begins, and when the next one takes over. */
export function span(story: Story, id: string): Span {
  const i = story.shots.findIndex((s) => s.id === id)
  if (i < 0) return [Infinity, Infinity]
  return [story.shots[i].at, i + 1 < story.shots.length ? story.shots[i + 1].at : story.end]
}

/** How loud Assisa's voice is at `t` (0 → 1), from her real recording; 0 when she isn't speaking. */
export function voiceLevel(story: Story, t: number): number {
  for (const l of story.assisa) {
    const v = VOICE[l.id]
    if (v && t >= l.from && t < l.from + v.seconds) return v.levels[Math.floor((t - l.from) * FPS)] ?? 0
  }
  return 0
}

export const clockFace = (minutes: number) => `${Math.floor(minutes / 60)}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`
const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x))
/** Minutes since midnight as a clock runs on from `a` to `b` across a span of the film. */
export const runOn = (t: number, [t0, t1]: Span, a: number, b: number) => a + (b - a) * ease(Math.min(1, Math.max(0, (t - t0) / (t1 - t0))))

export const cue = (at: number, name: string, gain: number, len?: number): Cue => ({ at: Math.max(0, at), file: `audio/sfx/${name}`, gain, len })

/** The words both films share. What Assisa and the customer say is written as they say it. */
export const WORDS = {
  ask: ['What if they could', 'just say it?'] as [string, string],
  wetin: 'Wetin happen?',
  correct: 'Is this correct?',
  story: 'I send ₦50,000 give my brother yesterday. The money no enter.',
  yes: 'Yes, that’s correct',
  details: { name: 'Kehinde Ogundeyi', account: '0123456789', amount: '₦50,000' },
  tag: ['You talk', 'We take it down'] as [string, string],
}
/** The same track as the first film; this is where its whole band comes back. */
export const MUSIC = { file: 'audio/mixkit-music-1084.mp3', liftAt: 45.94 }

/**
 * Assisa goes down the form, box by box, as the app does: she asks for the name, then the account
 * number, then what happened (one answer fills three boxes), then asks if it is correct.
 * Her four lines are her own recordings. `narrator`: how long the narrator speaks over
 * the customer's story, so Assisa does not talk across him.
 */
export function formTalk(start: number, narrator: number) {
  let t = start
  const line = (id: string, guess: number, gap: number): Line => {
    const l = { id, from: t, to: t + (VOICE[id]?.to ?? guess) }
    t = l.to + gap
    return l
  }
  // "May I know your name, please?" She answers at the tablet; then the form pops out and her name lands.
  const name = line('name', 1.6, 0.25)
  const sayName = t
  const formAt = sayName + 0.9
  const fillName: Span = [sayName + 1.15, sayName + 1.7]
  t = fillName[1] + 0.3
  // "Thank you, Kehinde. And your account number?"
  const account = line('account', 2.7, 0.25)
  const sayAccount = t
  const fillAccount: Span = [t + 0.3, t + 0.95]
  t = fillAccount[1] + 0.3
  // "Wetin happen?" Her own sentence ticks the right box, gives the amount, and is written down.
  const wetin = line('wetin', 0.8, 0.3)
  const sayStory = t
  const tick: Span = [t + 1.0, t + 1.3]
  const amount: Span = [t + 1.6, t + 2.0]
  const words: Span = [t + 2.3, t + 3.4]
  const narrateAt = sayStory + 0.35
  t = Math.max(words[1] + 0.5, narrateAt + narrator + 0.35)
  // "Is this correct?"
  const correct = line('correct', 1.0, 0.25)
  const yes = t
  const confirmed = yes + 0.75
  const spoken = WORDS.details.account.replace(/(\d{4})(\d{3})(\d{3})/, '$1 $2 $3')
  return {
    lines: [name, account, wetin, correct],
    fill: { name: fillName, account: fillAccount, tick, amount, words },
    asks: [
      { at: name.from, words: 'Your name?' },
      { at: account.from, words: 'Account number?' },
      { at: wetin.from, words: WORDS.wetin },
      { at: correct.from, words: WORDS.correct, sub: 'Read it back, then say yes' },
    ] as Ask[],
    says: [
      { at: sayName, until: account.from, text: WORDS.details.name },
      { at: sayAccount, until: wetin.from, text: spoken },
      { at: sayStory, until: correct.from, text: WORDS.story },
      { at: yes, until: Infinity, text: WORDS.yes, yes: true },
    ] as Says[],
    sayName,
    formAt,
    narrateAt,
    yes,
    confirmed,
    end: confirmed + 0.7,
  }
}
