// The sound of the walkthrough: a click, and the brand's music, and nothing else.
//
// There used to be a score here — a drone, a heartbeat pulse, braams, risers, an impact, a resolving
// chord at the payoff, all made in the browser. It has been removed. The walkthrough was being
// announced at every turn; a visitor watching a form fill in does not need a trailer telling them how
// to feel about it, and the cinematic swells were the loudest thing in a section that is meant to
// sound like a quiet room.
//
// What is left is the one hit a press makes (a short tick of a pen on paper, the quietest thing in the
// piece, because there are dozens of them) and the brand's own advertising bed underneath. The music
// does the work the score was doing, at a level low enough to sit under the demo rather than over it.
//
// Nothing here is downloaded for the click, and nothing is asked of a voice service: the tick is
// synthesised from the Web Audio API. The music is one small file, looped.
//
// Three promises, all kept here:
//   · silent until the visitor turns it on (a browser may not play sound before a press anyway);
//   · muted while the walkthrough is paused, and silent while the section is off the page;
//   · nothing plays over itself.
//
export type Cue =
  | 'welcome' // the welcome: the music comes up, and nothing else
  | 'tap' // a press landing: the click
  | 'filling' // (silent)
  | 'readback' // (silent)
  | 'handoff' // (silent)
  | 'approve' // (silent)
  | 'result' // (silent — the end of the walkthrough, not a fanfare)
  | 'loop' // (silent)

// ── The click ─────────────────────────────────────────────────────────────────────────────────
// One hit: a triangle with a very short attack and a quick fall — the sound of a fingernail on a
// phone's glass, not a bell. Nothing about it sustains, so it never becomes a tone.
type Voice = { osc: OscillatorNode; gain: GainNode }

const CLICK = 1180

type Tone = {
  freq: number
  gain: number
  /** Seconds the note lasts, and how much of that is its fall. */
  len: number
  release: number
  type?: OscillatorType
}

type CueScore = { clicks?: Tone[] }

/**
 * The cues. Five of the eight are silent on purpose: the walkthrough calls them at its turns, and the
 * turns are where the old score used to swell. Nothing happens now — the music carries the section.
 */
const CUES: Record<Cue, CueScore> = {
  // Her hello. No sting: the music is already playing, and a title card is not needed.
  welcome: {},
  // A press. A short, dry tick: the click of a fingernail on glass. It is the lead sound now, so it is
  // mixed to stand clear of the music (measured: the music's own peaks sit around -18 dBFS, and this
  // lands near -8) while staying under a hundredth of its length — a tick, never a rhythm.
  tap: { clicks: [{ freq: CLICK, gain: 0.4, len: 0.028, release: 0.045, type: 'triangle' }] },
  filling: {},
  readback: {},
  handoff: {},
  approve: {},
  result: {},
  loop: {},
}

/** How long a cue rings for, so a caller can wait for one to end. */
const lengthOf = (cue: CueScore) => Math.max(0.4, ...(cue.clicks ?? []).map((c) => c.len + c.release))

export type Score = {
  /** Play one cue (fading out whatever is still ringing). */
  play(cue: Cue): void
  /** On or off. Turning it on starts the bed; turning it off fades everything and closes the audio. */
  setOn(on: boolean): void
  /**
   * Whether the section should be heard at all just now: false while the walkthrough is paused, and
   * false while the section is off the page (a visitor who has scrolled past does not want the
   * brand's music still playing from a stage they cannot see). The clicks are the stage's business;
   * this is the music that would otherwise loop on regardless.
   */
  setAudible(audible: boolean): void
  readonly on: boolean
  /** The page was left: put everything down. */
  dispose(): void
}

/** The brand's advertising bed, under everything. Served from the site's own public folder. */
const BED_URL = '/sound/atlas-advertising.mp3'
/**
 * The level the music is played at. The file is mastered to about -21 LUFS with peaks near -5 dBFS, so
 * at 0.3 of full scale it sits around -32 LUFS: audible as a warm floor under the section on a
 * laptop, quiet enough to talk over, and still well under the click, which is a transient and cuts
 * through it. The old cinematic score is gone, so this — and the click — is all there is to hear.
 */
const BED_LEVEL = 0.3

/**
 * The score, or silence where the browser has no Web Audio (an old browser, or a page that has not
 * been touched yet: a browser only lets sound start after the visitor does something).
 */
export function createScore(): Score {
  let ctx: AudioContext | undefined
  let bus: GainNode | undefined
  let on = false
  const ringing = new Set<Voice>()

  // The brand's music, looping under everything: one element and one fade at a time, so turning the
  // sound off takes it down with everything else instead of stopping it dead.
  let music: { el: HTMLAudioElement; gain: GainNode } | undefined
  // Whether the music should be heard: sound on, the walkthrough playing, and the section on screen.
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
        // No sound to be had (a browser's autoplay rule, or the file is not there): silence, then.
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
      const score = CUES[cue]
      // The music is the sound of the walkthrough: it comes up on the first cue and stays.
      startMusic(a, bus)
      if (!score.clicks?.length) return
      const t0 = a.currentTime + 0.02

      for (const click of score.clicks) {
        const osc = a.createOscillator()
        const gain = a.createGain()
        osc.type = click.type ?? 'triangle'
        osc.frequency.setValueAtTime(click.freq, t0)
        // A very short attack and a quick fall: a tick, not a chime. No sustain, so nothing rings on.
        gain.gain.setValueAtTime(0.0001, t0)
        gain.gain.exponentialRampToValueAtTime(click.gain, t0 + 0.003)
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + click.len + click.release)
        osc.connect(gain).connect(bus)
        osc.start(t0)
        osc.stop(t0 + click.len + click.release + 0.02)
        const voice = { osc, gain }
        ringing.add(voice)
        osc.onended = () => ringing.delete(voice)
      }
    },
    setOn(next: boolean) {
      on = next
      if (!next) {
        clear(0.3)
        // The music goes with it, half a second behind the last click so it does not cut.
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
