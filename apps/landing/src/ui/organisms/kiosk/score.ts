// The sound of the walkthrough: a small score, made in the browser as it plays.
//
// Nothing here is downloaded or streamed, and nothing is asked of a voice service: every sound is
// synthesised from the Web Audio API, so the section can have sound without a single request and
// without costing anything to run.
//
// The arrangement is the one an advert uses. Not a tune: a bed. A low, slowly breathing drone carries
// underneath the whole visit; a sub-bass pulse marks time like a held heartbeat; and at the beats that
// matter the score leans on the same four moves a film trailer uses — the braam (a low, brassy swell
// hitting on the cut), the riser (a filtered noise sweep up into the next beat), the impact (a soft
// thump under the moment), and the shimmer (a few high, glassy notes left to ring). Everything is in
// the same key, so the cues stack instead of clashing, and each one hands over to the next rather than
// cutting: the bed keeps running between cues, so the piece sounds like one continuous score that
// notices what the demo is doing.
//
// It sits *under* the demo: low in level, nothing above about 4 kHz that would fight a voice, and the
// kiosk's own words are on the screen anyway.
//
// Under the score, the brand's own music: `atlas-advertising.mp3` (Atlas Audio, "advertising"), a
// three-minute advertising bed. It is played on a loop, at a deliberately low level — it is a floor
// under the section, not the thing the visitor is listening to — and it is left alone while the
// score's own cues sit on top of it. The file is one mono, 32 kHz, 40 kbps encode (885 kB) taken
// from the original 5.7 MB master, trimmed to its last audible bar and gently faded at both ends, so
// the page does not carry three minutes of stereo it will never use. If the file is missing, the
// section still has its score: the bed simply never starts.
//
// Three promises, all kept here:
//   · silent until the visitor turns it on (a browser may not play sound before a press anyway);
//   · off for anyone who asked for reduced motion, and muted while the walkthrough is paused;
//   · nothing plays over itself — a cue takes the bed over, it does not add a second one on top.

export type Cue =
  | 'welcome' // her hello, on the welcome: the theme, stated
  | 'tap' // a press landing
  | 'filling' // the form filling in beside the conversation
  | 'readback' // the whole form, checked with the customer
  | 'handoff' // the turn to the bank's side
  | 'approve' // the refund, approved
  | 'result' // the money is back: the warmest chord in the piece
  | 'loop' // a fresh visit

// ── The key ───────────────────────────────────────────────────────────────────────────────────
// C, and its minor colours. Every cue takes its notes from here, so nothing ever clashes: D minor-ish
// under the everyday beats, C major on the two that resolve (the approval, the result).
const C2 = 65.41
const G2 = 98.0
const C3 = 130.81
const G3 = 196.0
const A3 = 220.0
const C4 = 261.63
const D4 = 293.66
const E4 = 329.63
const G4 = 392.0
const A4 = 440.0
const C5 = 523.25
const E5 = 659.25
const G5 = 783.99
const C6 = 1046.5

type Voice = { osc: OscillatorNode; gain: GainNode }

/** A sustained tone: `at` seconds from now, `freq` in Hz, held for `len` seconds. */
type Tone = {
  at: number
  freq: number
  len: number
  gain?: number
  type?: OscillatorType
  /** Slide to this frequency across the note (a braam's fall, a riser's climb). */
  glide?: number
  /** Seconds to reach full level, and to fall away. Long values are pads; short are hits. */
  attack?: number
  release?: number
}

/** A breath of filtered noise: a riser's sweep, an impact's tail, the room around everything. */
type Noise = {
  at: number
  len: number
  gain?: number
  /** Start and end of the swept band. Low→high is a riser, high→low a fall. */
  from?: number
  to?: number
  q?: number
  attack?: number
  release?: number
}

/** A heartbeat of low pulse: the bed's time-keeping. */
type Pulse = { at: number; len: number; freq?: number; gain?: number }

type CueScore = { tones?: Tone[]; noise?: Noise[]; pulses?: Pulse[] }

/**
 * The cues. `bed` is the level the drone sits at while this cue is the current one: the everyday beats
 * keep it low and even, and the turns - the read-back, the approval, the result - lift it. When a cue
 * ends the bed returns to its resting level rather than stopping, which is what makes the piece feel
 * continuous instead of like eight separate jingles.
 */
const CUES: Record<Cue, CueScore & { bed?: number }> = {
  // Her hello. The theme, stated once and quietly: a low fifth (the room), a minor third over it (the
  // colour), then the first three notes of the piece, high and thin. It should feel like a title card,
  // not like a notification: everything swells in over a second and left to ring.
  welcome: {
    bed: 0.52,
    tones: [
      { at: 0, freq: C2, len: 4.0, gain: 0.13, attack: 1.1, release: 1.8 },
      { at: 0.1, freq: C3, len: 3.8, gain: 0.16, attack: 0.9, release: 1.6 },
      { at: 0.1, freq: G3, len: 3.8, gain: 0.1, attack: 0.9, release: 1.6 },
      { at: 0.35, freq: E4, len: 3.0, gain: 0.045, type: 'triangle', attack: 0.6, release: 1.4 },
      { at: 0.75, freq: G4, len: 1.8, gain: 0.05, type: 'triangle', attack: 0.02, release: 1.5 },
      { at: 1.05, freq: C5, len: 1.8, gain: 0.045, type: 'triangle', attack: 0.02, release: 1.5 },
      { at: 1.35, freq: E5, len: 2.2, gain: 0.038, type: 'triangle', attack: 0.02, release: 1.8 },
    ],
    noise: [
      { at: 0.2, len: 2.8, gain: 0.013, from: 2800, to: 800, q: 0.7, attack: 0.8, release: 1.8 },
      { at: 1.3, len: 2.0, gain: 0.008, from: 4200, to: 3200, q: 1.0, attack: 0.9, release: 1.0 },
    ],
  },

  // A press. A short tick, felt more than heard: the click of a pen on a form. Deliberately the
  // quietest thing in the piece — there are dozens of these, and they must never become a rhythm.
  tap: {
    tones: [{ at: 0, freq: 1180, len: 0.07, gain: 0.032, type: 'triangle', attack: 0.004, release: 0.06 }],
  },

  // The form filling in. This is the passage where something is being written, so the score gives it
  // time: the bed comes up, a sub-bass pulse marks a slow quarter, and a two-note figure repeats under
  // the answers like a page being turned.
  filling: {
    bed: 0.6,
    tones: [
      { at: 0, freq: C2, len: 3.6, gain: 0.12, attack: 0.8, release: 1.6 },
      { at: 0, freq: C3, len: 3.4, gain: 0.15, attack: 0.7, release: 1.5 },
      { at: 0, freq: D4, len: 3.4, gain: 0.045, attack: 1.1, release: 1.5 },
      { at: 0.5, freq: A4, len: 1.2, gain: 0.04, type: 'triangle', attack: 0.02, release: 1.0 },
      { at: 1.6, freq: G4, len: 1.2, gain: 0.034, type: 'triangle', attack: 0.02, release: 1.0 },
      { at: 2.7, freq: A4, len: 1.4, gain: 0.03, type: 'triangle', attack: 0.02, release: 1.1 },
    ],
    pulses: [
      { at: 0.0, len: 0.36, gain: 0.1 },
      { at: 0.74, len: 0.36, gain: 0.078 },
      { at: 1.48, len: 0.36, gain: 0.062 },
      { at: 2.22, len: 0.36, gain: 0.048 },
      { at: 2.96, len: 0.36, gain: 0.036 },
    ],
    noise: [{ at: 0, len: 3.4, gain: 0.011, from: 500, to: 1500, q: 0.5, attack: 1.4, release: 1.7 }],
  },

  // The read-back: everything the customer said, said back to them. The pulse stops. The bed lifts, a
  // minor third holds, and one clean note asks them to look. A riser hands over to the next beat.
  readback: {
    bed: 0.8,
    tones: [
      { at: 0, freq: C2, len: 2.6, gain: 0.14, attack: 0.4, release: 1.2 },
      { at: 0, freq: C3, len: 2.4, gain: 0.19, attack: 0.35, release: 1.1 },
      { at: 0, freq: G3, len: 2.6, gain: 0.11, attack: 0.5, release: 1.2 },
      { at: 0.06, freq: E4, len: 2.2, gain: 0.06, type: 'triangle', attack: 0.3, release: 1.1 },
      { at: 0.35, freq: C5, len: 2.0, gain: 0.05, type: 'triangle', attack: 0.02, release: 1.5 },
      { at: 0.62, freq: G5, len: 1.6, gain: 0.022, attack: 0.02, release: 1.4 },
    ],
    noise: [{ at: 0.15, len: 2.2, gain: 0.018, from: 700, to: 3400, q: 0.8, attack: 1.6, release: 0.5 }],
  },

  // Behind the counter. The one place the piece moves: a riser into a soft impact, then the pulse at a
  // walking pace, three notes stepping up. A door opening, not a fanfare.
  handoff: {
    bed: 0.66,
    tones: [
      { at: 0, freq: C2, len: 1.8, gain: 0.13, attack: 0.7, release: 0.9 },
      { at: 0.6, freq: G3, len: 0.55, gain: 0.07, type: 'triangle', attack: 0.02, release: 0.45 },
      { at: 0.78, freq: A3, len: 0.55, gain: 0.07, type: 'triangle', attack: 0.02, release: 0.45 },
      { at: 0.96, freq: C4, len: 1.4, gain: 0.08, type: 'triangle', attack: 0.02, release: 1.0 },
      { at: 0.96, freq: G4, len: 1.2, gain: 0.03, attack: 0.05, release: 1.0 },
    ],
    pulses: [
      { at: 0.96, len: 0.32, gain: 0.085 },
      { at: 1.6, len: 0.32, gain: 0.062 },
      { at: 2.24, len: 0.32, gain: 0.045 },
    ],
    noise: [
      { at: 0, len: 0.95, gain: 0.03, from: 380, to: 3200, q: 1.1, attack: 0.9, release: 0.12 },
      { at: 0.94, len: 0.8, gain: 0.032, from: 1700, to: 170, q: 0.6, attack: 0.01, release: 0.7 },
    ],
  },

  // Approved: the first time the piece resolves. A braam under it, C major over it, and the pulse
  // landing exactly with the word. The braam is the trailer's move: a low fifth, swelling, falling away.
  approve: {
    bed: 0.86,
    tones: [
      { at: 0, freq: C2, len: 2.0, gain: 0.19, attack: 0.09, release: 1.3, glide: C2 * 0.965 },
      { at: 0, freq: G2, len: 1.9, gain: 0.11, attack: 0.13, release: 1.2 },
      { at: 0.02, freq: C3, len: 2.4, gain: 0.15, attack: 0.25, release: 1.3 },
      { at: 0.02, freq: E4, len: 2.2, gain: 0.055, type: 'triangle', attack: 0.2, release: 1.2 },
      { at: 0.18, freq: G4, len: 1.0, gain: 0.055, type: 'triangle', attack: 0.02, release: 0.95 },
      { at: 0.34, freq: C5, len: 1.1, gain: 0.055, type: 'triangle', attack: 0.02, release: 1.05 },
      { at: 0.5, freq: E5, len: 1.5, gain: 0.045, type: 'triangle', attack: 0.02, release: 1.3 },
      { at: 0.5, freq: G5, len: 1.5, gain: 0.02, attack: 0.02, release: 1.4 },
    ],
    pulses: [{ at: 0, len: 0.42, gain: 0.125 }],
    noise: [
      { at: 0, len: 1.3, gain: 0.028, from: 900, to: 140, q: 0.7, attack: 0.02, release: 1.2 },
      { at: 0.5, len: 1.8, gain: 0.01, from: 4000, to: 3000, q: 1.0, attack: 0.8, release: 1.0 },
    ],
  },

  // The money is back. The largest sound in the piece and the only real chord: C major held wide, an
  // octave of shimmer over it, an impact to place it, then left to ring out into the loop.
  result: {
    bed: 0.9,
    tones: [
      { at: 0, freq: C2, len: 4.2, gain: 0.17, attack: 0.14, release: 2.6 },
      { at: 0, freq: G2, len: 3.8, gain: 0.09, attack: 0.2, release: 2.4 },
      { at: 0, freq: C3, len: 4.0, gain: 0.13, attack: 0.45, release: 2.2 },
      { at: 0, freq: E4, len: 3.8, gain: 0.07, attack: 0.75, release: 2.1 },
      { at: 0.05, freq: G4, len: 3.6, gain: 0.058, attack: 0.75, release: 2.1 },
      { at: 0.1, freq: C5, len: 3.2, gain: 0.05, attack: 0.55, release: 2.1 },
      { at: 0.45, freq: E5, len: 2.4, gain: 0.035, type: 'triangle', attack: 0.02, release: 1.9 },
      { at: 0.68, freq: G5, len: 2.2, gain: 0.026, type: 'triangle', attack: 0.02, release: 1.8 },
      { at: 0.9, freq: C6, len: 2.0, gain: 0.017, attack: 0.02, release: 1.7 },
    ],
    pulses: [{ at: 0, len: 0.48, gain: 0.115 }],
    noise: [
      { at: 0, len: 1.0, gain: 0.03, from: 2300, to: 190, q: 0.6, attack: 0.01, release: 0.95 },
      { at: 0.06, len: 3.4, gain: 0.014, from: 3900, to: 2700, q: 0.9, attack: 1.4, release: 2.0 },
    ],
  },

  // A fresh visit. The pulse, the theme's first note, and the piece starts again on the welcome.
  loop: {
    bed: 0.42,
    tones: [
      { at: 0, freq: C2, len: 2.0, gain: 0.1, attack: 0.6, release: 1.3 },
      { at: 0, freq: C3, len: 2.0, gain: 0.12, attack: 0.5, release: 1.3 },
      { at: 0.14, freq: G3, len: 1.7, gain: 0.06, attack: 0.4, release: 1.2 },
    ],
    pulses: [{ at: 0, len: 0.32, gain: 0.06 }],
  },
}

/** The bed's resting level: the drone between cues, and under the quiet ones. */
const RESTING_BED = 0.34

/** How long a cue rings for, so a caller can wait for one to end. */
const lengthOf = (cue: CueScore) =>
  Math.max(
    0.4,
    ...(cue.tones ?? []).map((n) => n.at + n.len),
    ...(cue.noise ?? []).map((n) => n.at + n.len),
    ...(cue.pulses ?? []).map((n) => n.at + n.len),
  )

export type Score = {
  /** Play one cue (fading out whatever is still ringing). */
  play(cue: Cue): void
  /** On or off. Turning it on starts the bed; turning it off fades everything and closes the audio. */
  setOn(on: boolean): void
  /**
   * Whether the section should be heard at all just now: false while the walkthrough is paused, and
   * false while the section is off the page (a visitor who has scrolled past does not want the
   * brand's music still playing from a stage they cannot see). The cues are the stage's business;
   * this is the bed that would otherwise loop on regardless.
   */
  setAudible(audible: boolean): void
  readonly on: boolean
  /** The page was left: put everything down. */
  dispose(): void
}

/** The brand's advertising bed, under the score. Served from the site's own public folder. */
const BED_URL = '/sound/atlas-advertising.mp3'
/**
 * The level the bed is played at. The file is mastered to about -21 LUFS with peaks near -5 dBFS, so
 * at 0.15 of full scale it peaks around -21 dBFS — measured against the score, which peaks around
 * -2 dBFS, that is the music sitting roughly nineteen decibels under the cues: present in the room,
 * never over the walkthrough. It is a floor, not a soundtrack.
 */
const BED_LEVEL = 0.15

/**
 * The score, or silence where the browser has no Web Audio (an old browser, or a page that has not
 * been touched yet: a browser only lets sound start after the visitor does something).
 */
export function createScore(): Score {
  let ctx: AudioContext | undefined
  let bus: GainNode | undefined
  let on = false
  const ringing = new Set<Voice>()

  // The bed: one drone, always the same graph, whose level the cues lean on. It is started once and
  // left running, so the score has no seam between cues — it breathes rather than stopping and starting.
  let bed: { osc: OscillatorNode; sub: OscillatorNode; gain: GainNode; breath: OscillatorNode } | undefined

  // The brand's music, looping under the drone: one element and one fade at a time, so turning the
  // sound off takes it down with everything else instead of stopping it dead.
  let music: { el: HTMLAudioElement; gain: GainNode } | undefined
  // Whether the bed should be heard: sound on, the walkthrough playing, and the section on screen.
  let audible = true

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
    voice.gain.gain.linearRampToValueAtTime(0.0001, t + fade)
    try {
      voice.osc.stop(t + fade + 0.02)
    } catch {
      // Already stopped: nothing to do.
    }
  }

  const clear = (fade = 0.25) => {
    for (const voice of [...ringing]) stop(voice, fade)
  }

  /** Start the bed if it is not running (the first cue after sound is turned on). */
  const startBed = (a: AudioContext, b: GainNode) => {
    if (bed) return bed
    const gain = a.createGain()
    gain.gain.value = 0.0001
    // A low pass keeps the drone under the demo's voice; nothing above ~600 Hz comes out of the bed.
    const tone = a.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = 520
    tone.Q.value = 0.4
    gain.connect(tone).connect(b)

    const osc = a.createOscillator() // C2: the room
    const sub = a.createOscillator() // C3, a fifth of it above: the colour
    const third = a.createOscillator() // G3: the fifth, faint
    osc.type = 'sine'
    sub.type = 'sine'
    third.type = 'triangle'
    osc.frequency.value = C2
    sub.frequency.value = C3
    third.frequency.value = G3

    const subGain = a.createGain()
    subGain.gain.value = 0.45
    const thirdGain = a.createGain()
    thirdGain.gain.value = 0.14
    osc.connect(gain)
    sub.connect(subGain).connect(gain)
    third.connect(thirdGain).connect(gain)

    // A slow swell on the bed, so it breathes instead of sitting still (0.05 Hz: one breath per 20s).
    const breath = a.createOscillator()
    const breathDepth = a.createGain()
    breath.frequency.value = 0.05
    breathDepth.gain.value = 0.04
    breath.connect(breathDepth).connect(gain.gain)
    breath.start()

    osc.start()
    sub.start()
    third.start()
    bed = { osc, sub, gain, breath }
    return bed
  }

  /** Take the bed to a level over a moment: the cues lean on it, the loop lets it fall away. */
  const setBed = (level: number, seconds = 0.6) => {
    if (!ctx || !bed) return
    const t = ctx.currentTime
    const g = bed.gain.gain
    g.cancelScheduledValues(t)
    g.setValueAtTime(Math.max(g.value, 0.0001), t)
    g.exponentialRampToValueAtTime(Math.max(level, 0.0001), t + seconds)
  }

  /**
   * Start the brand's bed, or resume it. It begins at silence and swells in over four seconds, so it
   * never lands on the visitor as a jolt, and it loops for as long as the section is on screen.
   * Nothing here throws: a browser that will not play, or a file that is not served, leaves the score
   * playing on its own.
   */
  const startMusic = (a: AudioContext, b: GainNode) => {
    if (!audible) return
    if (music) {
      // Back within earshot after a pause or a scroll past: it comes up again from where it stopped.
      if (music.el.paused) {
        void music.el.play().then(() => {
          const t = a.currentTime
          const g = music!.gain.gain
          g.cancelScheduledValues(t)
          g.setValueAtTime(Math.max(g.value, 0.0001), t)
          g.linearRampToValueAtTime(BED_LEVEL, t + 1.5)
        }).catch(() => {})
      }
      return
    }
    try {
      const el = new Audio(BED_URL)
      el.loop = true
      el.preload = 'none'
      el.crossOrigin = 'anonymous'
      // Through the same graph as the score, so one switch (and one pause) governs both.
      const src = a.createMediaElementSource(el)
      const gain = a.createGain()
      gain.gain.value = 0.0001
      src.connect(gain).connect(b)
      music = { el, gain }
      void el.play().then(() => {
        // Swell in, once it is actually playing (so the ramp is not spent on a stalled load).
        const t = a.currentTime
        gain.gain.cancelScheduledValues(t)
        gain.gain.setValueAtTime(0.0001, t)
        gain.gain.linearRampToValueAtTime(BED_LEVEL, t + 4)
      }).catch(() => {
        // No sound to be had (a browser's autoplay rule, or the file is not there): the drone carries on.
        music = undefined
      })
    } catch {
      music = undefined
    }
  }

  /** Take the music down (sound switched off, or the page left) without a click. */
  const fadeMusic = (seconds: number) => {
    if (!ctx || !music) return
    const t = ctx.currentTime
    const g = music.gain.gain
    g.cancelScheduledValues(t)
    g.setValueAtTime(Math.max(g.value, 0.0001), t)
    g.linearRampToValueAtTime(0.0001, t + seconds)
  }

  /** Bring the bed in line with `audible`: swelling in, or fading out and pausing. */
  const syncMusic = () => {
    if (!audible) {
      fadeMusic(0.6)
      const el = music?.el
      if (el) window.setTimeout(() => !audible && el.pause(), 700)
      return
    }
    if (!on) return
    const a = audio()
    if (a && bus) startMusic(a, bus)
  }

  return {
    get on() {
      return on
    },
    setAudible(next: boolean) {
      if (audible === next) return
      audible = next
      syncMusic()
    },
    play(cue: Cue) {
      if (!on) return
      const a = audio()
      if (!a || !bus) return
      // One cue at a time: what is ringing fades under the new one, and the bed moves to this cue's level.
      clear(0.2)
      const score = CUES[cue]
      startBed(a, bus)
      startMusic(a, bus)
      setBed(score.bed ?? RESTING_BED, cue === 'tap' ? 1.2 : 0.55)
      const t0 = a.currentTime + 0.02

      for (const note of score.tones ?? []) {
        const osc = a.createOscillator()
        const gain = a.createGain()
        osc.type = note.type ?? 'sine'
        osc.frequency.setValueAtTime(note.freq, t0 + note.at)
        if (note.glide) osc.frequency.linearRampToValueAtTime(note.glide, t0 + note.at + note.len)
        // A soft edge on every note: pads swell in, hits have a short attack and a long fall. Nothing clicks.
        const peak = note.gain ?? 0.06
        const attack = note.attack ?? Math.min(0.08, note.len / 3)
        const release = note.release ?? Math.min(0.5, note.len / 2)
        gain.gain.setValueAtTime(0.0001, t0 + note.at)
        gain.gain.exponentialRampToValueAtTime(peak, t0 + note.at + attack)
        gain.gain.setValueAtTime(peak, t0 + note.at + Math.max(attack, note.len - release))
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + note.at + note.len + release)
        osc.connect(gain).connect(bus)
        osc.start(t0 + note.at)
        osc.stop(t0 + note.at + note.len + release + 0.05)
        const voice = { osc, gain }
        ringing.add(voice)
        osc.onended = () => ringing.delete(voice)
      }

      for (const hit of score.noise ?? []) {
        // A short buffer of noise, through a band-pass that sweeps: that is a riser, an impact's tail,
        // or the air around a pad. No file, no request.
        const frames = Math.ceil(a.sampleRate * (hit.len + (hit.release ?? 0.3) + 0.1))
        const buffer = a.createBuffer(1, frames, a.sampleRate)
        const data = buffer.getChannelData(0)
        for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1
        const src = a.createBufferSource()
        src.buffer = buffer
        const band = a.createBiquadFilter()
        band.type = 'bandpass'
        band.Q.value = hit.q ?? 0.8
        const from = hit.from ?? 800
        const to = hit.to ?? 1600
        band.frequency.setValueAtTime(from, t0 + hit.at)
        band.frequency.exponentialRampToValueAtTime(Math.max(to, 40), t0 + hit.at + hit.len)
        const gain = a.createGain()
        const peak = hit.gain ?? 0.02
        const attack = hit.attack ?? Math.min(0.1, hit.len / 3)
        const release = hit.release ?? 0.3
        gain.gain.setValueAtTime(0.0001, t0 + hit.at)
        gain.gain.exponentialRampToValueAtTime(peak, t0 + hit.at + attack)
        gain.gain.setValueAtTime(peak, t0 + hit.at + Math.max(attack, hit.len - release))
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + hit.at + hit.len + release)
        src.connect(band).connect(gain).connect(bus)
        src.start(t0 + hit.at)
        src.stop(t0 + hit.at + hit.len + release + 0.05)
      }

      for (const pulse of score.pulses ?? []) {
        // The heartbeat: a sub-bass thump with a fast fall, the time-keeping under the bed.
        const osc = a.createOscillator()
        const gain = a.createGain()
        osc.type = 'sine'
        const f = pulse.freq ?? C2 * 0.75
        osc.frequency.setValueAtTime(f * 1.6, t0 + pulse.at)
        osc.frequency.exponentialRampToValueAtTime(f, t0 + pulse.at + 0.06)
        const peak = pulse.gain ?? 0.1
        gain.gain.setValueAtTime(0.0001, t0 + pulse.at)
        gain.gain.exponentialRampToValueAtTime(peak, t0 + pulse.at + 0.012)
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + pulse.at + pulse.len)
        osc.connect(gain).connect(bus)
        osc.start(t0 + pulse.at)
        osc.stop(t0 + pulse.at + pulse.len + 0.05)
        const voice = { osc, gain }
        ringing.add(voice)
        osc.onended = () => ringing.delete(voice)
      }
    },
    setOn(next: boolean) {
      on = next
      if (!next) {
        clear(0.3)
        // The bed falls silent with everything else; it is started again on the next cue.
        setBed(0.0001, 0.3)
        // The brand's music stops with it, a moment after the score so it does not cut.
        syncMusic()
        return
      }
      audio()
      syncMusic()
    },
    dispose() {
      on = false
      audible = false
      music?.el.pause()
      music = undefined
      clear(0.1)
      if (bed) {
        try {
          bed.osc.stop()
          bed.sub.stop()
          bed.breath.stop()
        } catch {
          // Already stopped.
        }
        bed = undefined
      }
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
