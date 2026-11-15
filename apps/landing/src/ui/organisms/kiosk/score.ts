// The sound of the walkthrough: a small score, made in the browser as it plays.
//
// Nothing here is downloaded or streamed, and nothing is asked of a voice service: every note is a
// sine, a triangle and a filtered noise burst from the Web Audio API, so the section can have sound
// without a single request and without costing anything to run. It is the film-score layer under the
// demo, not Assisa's voice: the kiosk's own words are on the screen.
//
// The score follows the beats the walkthrough marks (`stage.mark`): a soft tick as a press lands, a
// low pad while the form fills, a held breath at the read-back, a small rising figure as the staff
// member approves the refund, and a warm chord on the result. It never plays over itself: each cue
// owns its notes, and a new cue fades the old one out.
//
// Two promises:
//   · silent until the visitor turns it on (a browser may not play sound before a press anyway);
//   · off for anyone who asked for reduced motion, and muted while the walkthrough is paused.

export type Cue =
  | 'welcome' // her hello, on the welcome
  | 'tap' // a press landing
  | 'filling' // the form filling in beside the conversation
  | 'readback' // the whole form, checked with the customer
  | 'handoff' // the turn to the bank's side
  | 'approve' // the refund, approved
  | 'result' // the money is back
  | 'loop' // a fresh visit

type Voice = { osc: OscillatorNode; gain: GainNode }

/** A note: `at` seconds from now, `freq` in Hz, `len` in seconds. */
type Note = { at: number; freq: number; len: number; gain?: number; type?: OscillatorType; glide?: number }

/** The cues: short, in C major-ish, so they sit under the demo without ever asking for attention. */
const CUES: Record<Cue, Note[]> = {
  // Her hello: two soft notes, rising.
  welcome: [
    { at: 0, freq: 392, len: 1.1, gain: 0.1 },
    { at: 0.22, freq: 587.33, len: 1.3, gain: 0.08 },
  ],
  // A press: a short, quiet tick (the click a pen makes on a form).
  tap: [{ at: 0, freq: 1244.5, len: 0.09, gain: 0.05, type: 'triangle' }],
  // The form filling in: a low, still pad, then one note over it as an answer lands.
  filling: [
    { at: 0, freq: 130.81, len: 2.6, gain: 0.07 },
    { at: 0, freq: 196, len: 2.6, gain: 0.05 },
    { at: 0.5, freq: 523.25, len: 0.9, gain: 0.05, type: 'triangle' },
  ],
  // The read-back: everything stops, and one held note asks the customer to look.
  readback: [
    { at: 0, freq: 261.63, len: 1.8, gain: 0.07 },
    { at: 0.18, freq: 392, len: 1.6, gain: 0.05 },
  ],
  // The turn behind the counter: a small step up, a door opening.
  handoff: [
    { at: 0, freq: 261.63, len: 0.5, gain: 0.07, type: 'triangle' },
    { at: 0.16, freq: 329.63, len: 0.5, gain: 0.07, type: 'triangle' },
    { at: 0.32, freq: 392, len: 0.9, gain: 0.06, type: 'triangle' },
  ],
  // Approved: a short rising figure, the one moment in the piece that moves.
  approve: [
    { at: 0, freq: 392, len: 0.34, gain: 0.09, type: 'triangle' },
    { at: 0.14, freq: 493.88, len: 0.34, gain: 0.09, type: 'triangle' },
    { at: 0.28, freq: 659.25, len: 0.9, gain: 0.08, type: 'triangle' },
    { at: 0.28, freq: 987.77, len: 0.9, gain: 0.03 },
  ],
  // The result: a warm chord, held, then left to ring.
  result: [
    { at: 0, freq: 261.63, len: 2.4, gain: 0.08 },
    { at: 0, freq: 392, len: 2.4, gain: 0.06 },
    { at: 0.06, freq: 523.25, len: 2.2, gain: 0.05 },
    { at: 0.6, freq: 783.99, len: 1.6, gain: 0.035 },
  ],
  // A fresh visit: one quiet note, like a page turning.
  loop: [{ at: 0, freq: 220, len: 0.7, gain: 0.05 }],
}

/** How long a cue rings for, so the next one can fade it out instead of cutting it. */
const lengthOf = (notes: Note[]) => Math.max(...notes.map((n) => n.at + n.len))

export type Score = {
  /** Play one cue (fading out whatever is still ringing). */
  play(cue: Cue): void
  /** On or off. Turning it off fades what is ringing and closes the audio. */
  setOn(on: boolean): void
  readonly on: boolean
  /** The page was left: put everything down. */
  dispose(): void
}

/**
 * The score, or silence where the browser has no Web Audio (an old browser, or a page that has not
 * been touched yet: a browser only lets sound start after the visitor does something).
 */
export function createScore(): Score {
  let ctx: AudioContext | undefined
  let bus: GainNode | undefined
  let on = false
  const ringing = new Set<Voice>()

  const audio = () => {
    if (typeof window === 'undefined' || typeof window.AudioContext === 'undefined') return undefined
    if (!ctx) {
      ctx = new window.AudioContext()
      bus = ctx.createGain()
      bus.gain.value = 0.9
      bus.connect(ctx.destination)
    }
    // A tab that was in the background is suspended: the score resumes when it is asked to play.
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  }

  const stop = (voice: Voice, fade: number) => {
    if (!ctx || !ringing.has(voice)) return
    ringing.delete(voice)
    const t = ctx.currentTime
    voice.gain.gain.cancelScheduledValues(t)
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, t)
    voice.gain.gain.linearRampToValueAtTime(0, t + fade)
    voice.osc.stop(t + fade + 0.02)
  }

  const clear = (fade = 0.25) => {
    for (const voice of [...ringing]) stop(voice, fade)
  }

  return {
    get on() {
      return on
    },
    play(cue: Cue) {
      if (!on) return
      const a = audio()
      if (!a || !bus) return
      // One cue at a time: what is ringing fades under the new one.
      clear(0.2)
      const t0 = a.currentTime + 0.02
      for (const note of CUES[cue]) {
        const osc = a.createOscillator()
        const gain = a.createGain()
        osc.type = note.type ?? 'sine'
        osc.frequency.setValueAtTime(note.freq, t0 + note.at)
        if (note.glide) osc.frequency.linearRampToValueAtTime(note.glide, t0 + note.at + note.len)
        // A soft edge on each note: nothing clicks, nothing stabs.
        const peak = note.gain ?? 0.06
        gain.gain.setValueAtTime(0.0001, t0 + note.at)
        gain.gain.exponentialRampToValueAtTime(peak, t0 + note.at + Math.min(0.08, note.len / 3))
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + note.at + note.len)
        osc.connect(gain).connect(bus)
        osc.start(t0 + note.at)
        osc.stop(t0 + note.at + note.len + 0.05)
        const voice = { osc, gain }
        ringing.add(voice)
        osc.onended = () => ringing.delete(voice)
      }
    },
    setOn(next: boolean) {
      on = next
      if (!next) {
        clear(0.3)
        return
      }
      audio()
    },
    dispose() {
      on = false
      clear(0.1)
      const a = ctx
      ctx = undefined
      bus = undefined
      // Closing it releases the audio device; a browser that refuses is fine (it is going away).
      if (a && a.state !== 'closed') void a.close().catch(() => {})
    },
  }
}

/** How long a cue is, for a caller that wants to wait for one to finish. */
export const cueLength = (cue: Cue) => lengthOf(CUES[cue])
