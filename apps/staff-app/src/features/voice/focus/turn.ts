import { analyse, FRAME, FRAME_MS, type Frame } from './frames'
import { SpeechDetector, voiceLike } from './detector'
import { FAR_DB, OTHER, type FocusSession, type Who } from './session'
import { compare, emptyPrint, merge, printOf } from './voiceprint'

// One customer turn, frame by frame: wait for the customer to start, follow them while they speak,
// and stop when THEY stop, even if someone nearby keeps talking. Then keep only the customer's
// speech for transcription. Works the same in the browser (micRecorder.ts) and in the tests.

/** What listening knew about the speech it passed on. */
export type Heard = {
  /** customer: the voice Assisa learned this conversation. unsure: a different or unclear voice
   *  close by. unknown: Assisa hasn't learned the customer's voice yet. */
  focus: 'customer' | 'unsure' | 'unknown'
  /** The customer and someone else spoke over each other. */
  overlap: boolean
  /** Speech from someone else that was left out (ms). */
  ignoredMs: number
}

export type TurnResult = { audio: Float32Array; heard: Heard; /** Learn from this turn: call once it was understood. */ commit: () => void }

export type TurnOptions = {
  session: FocusSession
  /** Silence (from the customer) that ends the turn. */
  silenceMs?: number
  maxMs?: number
  /** Give up if nobody starts speaking within this time. */
  waitMs?: number
  /** True while Assisa is still talking: only a clear cut-in by the customer starts a turn. */
  hold?: () => boolean
  /**
   * The customer tapped to speak. Whoever speaks at the screen now is answering: a voice softer
   * than the one she learned, or one that sounds different, is not left out as "someone else".
   * It is passed on as "unsure" (so the words still have to answer her question), and noise,
   * clicks and her own echo are left out as always.
   */
  sure?: boolean
}

export type TurnEvent = 'start' | 'ignored' | 'end' | null

/** Onset: this many voiced frames in the last ONSET_OF (about 0.1–0.15 s of voice). */
const ONSET = 3
const ONSET_OF = 5
/**
 * Cutting in while Assisa talks: a person interrupting says several clear syllables over her at once,
 * with no gap — about 0.25 s of unbroken voice, a little louder than her own voice from the speaker,
 * and not sounding like her echo. It was 0.4 s, which measured 0.77 s from the customer speaking to
 * her stopping: long enough to feel like she couldn't be interrupted. A single word from the room, a
 * door or a cough still never gets there: the count needs almost every frame of a quarter second to
 * be voice, end to end, and the echo checks above still have to pass.
 */
const CUT_IN = 8
const CUT_IN_OF = 10
/** Assisa's first half-second: only her echo is learned (nobody interrupts that fast). */
const ECHO_LEARN = 12
const PRE_ROLL = 20 // ~0.6 s kept before the start, so the first syllable isn't cut
const MERGE_GAP = 10 // pauses shorter than ~0.3 s are inside one stretch of speech
const PAD = 5 // ~0.15 s of audio kept around each stretch of speech
const WINDOW = 16 // ~0.5 s windows for "who is speaking now"
const SHORT = 8 // ~0.25 s of voice: in overlapping speech, one voice usually dominates each of these
/** While Assisa talks, a cut-in must be this much louder than her echo's peaks (dB): a voice clearly
 *  over the speaker, not the room's own level next to it. */
const OVER_ECHO = 3
/** A stretch this much quieter than the loudest one in the turn, in a different voice, is background. */
const QUIETER_DB = 10

type Slot = { raw: Float32Array; f: Frame; speech: boolean; voiced: boolean }

export class FocusedTurn {
  private detector = new SpeechDetector()
  private t = 0
  private waitFrom = 0
  private speaking = false
  private startedAt = 0
  private lastCustomer = 0
  private pre: Slot[] = []
  private rec: Slot[] = []
  /** Speech from before the turn began, while Assisa is still learning whose voice is whose. */
  private early: Frame[] = []
  private recent: Frame[] = [] // the last WINDOW speech frames while speaking
  private peakDb = -Infinity // loudest ~0.25 s of voice in this turn
  private ignoredMs = 0
  private heldFrames = 0
  /** Assisa was talking on the previous frame. */
  private wasHeld = false
  /** A start is being turned down (echo, or someone far away): counted once, not every frame. */
  private refusing = false
  private unvoiced = 0
  private done: TurnResult | null | undefined
  private readonly o: Required<Omit<TurnOptions, 'hold' | 'sure'>> & Pick<TurnOptions, 'hold' | 'sure'>

  constructor(options: TurnOptions) {
    this.o = { silenceMs: 1100, maxMs: 20000, waitMs: 9000, ...options }
  }

  /** The turn's result once it ended: the customer's speech, or null if they didn't speak. */
  get result() {
    return this.done
  }

  /** Feed one frame (FRAME samples at 16 kHz). */
  push(raw: Float32Array): TurnEvent {
    if (this.done !== undefined) return null
    const s = this.o.session
    const f = analyse(raw)
    this.t += FRAME_MS
    const held = !this.speaking && !!this.o.hold?.()

    // While Assisa talks, speech must stand out more (her echo is checked when a turn starts).
    const d = this.detector.push(f, held ? 16 : 10, !held && !this.speaking)
    const slot: Slot = { raw: Float32Array.from(raw), f, speech: d.speech, voiced: d.voiced }

    if (!this.speaking) {
      if (held) this.waitFrom = this.t // the wait for an answer starts when Assisa stops
      this.heldFrames = held ? this.heldFrames + 1 : 0
      // She just stopped: what was recorded while she talked is hers (and her echo), not the start
      // of an answer. Without this the first half-second of the answer was her own voice.
      if (this.wasHeld && !held) this.pre = []
      this.wasHeld = held
      this.pre.push(slot)
      if (this.pre.length > PRE_ROLL) this.pre.shift()
      // Before the customer's voice is known, remember what is said at the screen while she talks
      // (a video playing beside them is at the screen too, and must not be taken for an answer).
      if (voiceLike(f) && !s.ready) {
        this.early.push(f)
        if (this.early.length > WINDOW) this.early.shift()
      }
      const last = this.pre.slice(-(held ? CUT_IN_OF : ONSET_OF))
      // A cut-in is a person speaking, not just a loud frame: nearly every frame of the window has to
      // be voice, end to end — a knock, a door or a cough at the same level is one or two frames.
      const voiced = last.filter((x) => x.voiced).length
      const onset = held ? this.heldFrames > ECHO_LEARN && voiced >= CUT_IN : voiced >= ONSET
      // (After the first moments, a voice clearly louder than her echo is someone else: not learned.)
      const echoLike = this.heldFrames <= ECHO_LEARN || Number.isNaN(s.echoPeak) || f.db < s.echoPeak + OVER_ECHO
      if (held && voiceLike(f) && f.db - this.floorDb() > 6 && echoLike) {
        // Assisa's own voice, as the microphone hears it: learn it, to tell it from the customer.
        s.noteEchoLevel(f.db)
        s.hearEcho(printOf([f]))
      }
      // A new episode only after a real pause (not the gaps between words).
      this.unvoiced = slot.voiced ? 0 : this.unvoiced + 1
      if (this.unvoiced > MERGE_GAP) this.refusing = false
      if (onset && this.acceptsStart(last.map((x) => x.f), held)) {
        this.speaking = true
        this.startedAt = this.t
        this.lastCustomer = this.t
        this.rec = held ? this.fromCutIn() : this.pre.slice(-12)
        this.pre = []
        this.recent = []
        this.peakDb = -Infinity
        if (held && !s.ready) this.recent = this.early.slice(-WINDOW)
        return 'start'
      }
      if (this.t - this.waitFrom > this.o.waitMs) return this.finish(null)
      return null
    }

    this.rec.push(slot)
    if (d.speech) {
      this.recent.push(f)
      if (this.recent.length > WINDOW) this.recent.shift()
      if (this.isCustomerNow(f)) this.lastCustomer = this.t
    }
    if (this.t - this.lastCustomer > this.o.silenceMs || this.t - this.startedAt > this.o.maxMs) return this.close()
    return null
  }

  /** End now (the stop button): whatever the customer said so far. */
  stop(): TurnResult | null {
    if (this.done !== undefined) return this.done
    if (!this.speaking) this.finish(null)
    else this.close(true)
    return this.done ?? null
  }

  /** A cut-in: keep the audio from where the customer's voice rose above Assisa's echo, not her words. */
  private fromCutIn() {
    const peak = this.o.session.echoPeak
    if (Number.isNaN(peak)) return this.pre.slice(-12)
    // Walk back through the customer's speech (near or above the echo's peaks; a couple of quieter
    // frames, like a consonant, are allowed), and stop where only the echo remains.
    let from = this.pre.length
    let quiet = 0
    while (from > 0) {
      const x = this.pre[from - 1]
      quiet = x.f.db > peak - 6 ? 0 : quiet + 1
      if (quiet > 2) break
      from--
    }
    return this.pre.slice(Math.min(this.pre.length - 1, from + quiet))
  }

  private floorDb() {
    return Number.isNaN(this.detector.floor) ? -70 : this.detector.floor
  }

  /** Should this onset start the customer's turn? */
  private acceptsStart(onset: Frame[], held: boolean) {
    const s = this.o.session
    const db = onset.reduce((a, x) => a + x.db, 0) / onset.length
    const refuse = (why: 'echoes' | 'ignored') => {
      if (!this.refusing) s.count(why)
      this.refusing = true
      return false
    }
    if (held && !Number.isNaN(s.echoPeak) && db < s.echoPeak + OVER_ECHO) return refuse('echoes')
    if (held && s.soundsLikeEcho(printOf(onset))) return refuse('echoes')
    // Someone well away from the screen (quieter than the customer usually is) doesn't start a turn.
    // (Not when they tapped to speak: a soft voice at the screen is theirs.)
    if (!this.o.sure && s.ready && s.customer.db - db > FAR_DB + 4) return refuse('ignored')
    return true
  }

  /** Is the speech right now the customer's (rather than someone else carrying on nearby)? */
  private isCustomerNow(f: Frame) {
    const s = this.o.session
    if (voiceLike(f)) {
      // Track the loudest voice in this turn, smoothed over a few frames.
      const loud = this.recent.slice(-8).filter(voiceLike)
      if (loud.length >= 4) this.peakDb = Math.max(this.peakDb, loud.reduce((a, x) => a + x.db, 0) / loud.length)
    }
    if (this.recent.length < WINDOW) return true
    if (s.ready && !this.o.sure) {
      const j = s.judge(printOf(this.recent))
      if (j.who === 'unknown') return true
      return !((j.who === 'other' && j.far) || j.levelGap > FAR_DB + 8)
    }
    const db = this.recent.reduce((a, x) => a + x.db, 0) / this.recent.length
    return !(this.peakDb - db > QUIETER_DB + 2)
  }

  private finish(result: TurnResult | null): TurnEvent {
    this.done = result
    return 'end'
  }

  /** The customer stopped: keep their speech, drop other voices. */
  private close(stopped = false): TurnEvent {
    const s = this.o.session
    const stretches = this.stretches()
    const judged = stretches.map((st) => {
      const print = printOf(st.slots.map((x) => x.f))
      return { ...st, print, j: s.judge(print) }
    })

    // Before the customer's voice is known, the loudest voice in the turn stands in for it.
    const loudest = judged.filter((x) => x.print.n >= 6).sort((a, b) => b.print.db - a.print.db)[0]
    const keep = judged.filter((x) => {
      if (x.print.n < 3) return false // a click or a breath, not words
      if (s.ready) {
        if (s.soundsLikeEcho(x.print)) return false
        const { who, levelGap } = x.j
        return !((who === 'other' && levelGap > FAR_DB) || (who === 'unsure' && levelGap > FAR_DB + 4) || levelGap > FAR_DB + 10)
      }
      if (!loudest || x === loudest) return true
      const c = compare(loudest.print, x.print)
      // A stretch in another voice and clearly quieter than the loudest one is background. (While
      // the voice is still being learned, "another voice" has to be a clear difference: the same
      // customer, a little quieter as they turn to the screen, was being dropped as someone else's.)
      const other = c.score > (s.ready ? OTHER : OTHER + 0.6)
      return !(c.levelGap > QUIETER_DB && other)
    })
    // They tapped to speak and everything was left out as someone else's: the loudest voice at
    // the screen is taken as theirs, in doubt.
    if (!keep.length && this.o.sure && loudest && !s.soundsLikeEcho(loudest.print)) keep.push(loudest)
    const ms = (n: number) => n * FRAME_MS
    const dropped = judged.filter((x) => !keep.includes(x)).reduce((a, x) => a + ms(x.end - x.start), 0)

    if (!keep.length) {
      // Only someone else spoke: carry on waiting for the customer, as a person would.
      this.ignoredMs += dropped
      s.count('ignored')
      if (stopped) return this.finish(null)
      this.speaking = false
      this.rec = []
      this.recent = []
      this.waitFrom = this.t
      return 'ignored'
    }
    if (dropped) s.count('ignored')
    this.ignoredMs += dropped

    // Who was speaking: the customer, someone unclear, or (not learned yet) unknown.
    const labels: Who[] = keep.map((x) => (x.j.who === 'other' ? 'unsure' : x.j.who))
    const overlap = s.ready && this.overlapIn(keep.flatMap((x) => x.slots.map((y) => y.f)))
    const focus: Heard['focus'] = !s.ready ? 'unknown' : labels.every((w) => w === 'customer') && !overlap ? 'customer' : 'unsure'
    const print = emptyPrint()
    keep.forEach((x) => merge(print, x.print))
    const near = !s.ready || !!this.o.sure || s.customer.db - print.db <= FAR_DB
    const learnAs: Who = !s.ready ? 'unknown' : focus === 'customer' && !overlap ? 'customer' : 'unsure'

    let committed = false
    const audio = level(join(keep.map((x) => this.rec.slice(Math.max(0, x.start - PAD), x.end + PAD).map((y) => y.raw))))
    return this.finish({
      audio,
      heard: { focus, overlap, ignoredMs: Math.round(this.ignoredMs) },
      commit: () => {
        if (committed || overlap) return
        committed = true
        s.learn(print, learnAs, near)
      },
    })
  }

  /** Stretches of speech in the recording, with short pauses inside them. */
  private stretches() {
    const out: { start: number; end: number; slots: Slot[] }[] = []
    let from = -1
    let lastSpeech = -1
    this.rec.forEach((x, i) => {
      if (!x.speech) return
      if (from >= 0 && i - lastSpeech > MERGE_GAP) {
        out.push({ start: from, end: lastSpeech + 1, slots: this.rec.slice(from, lastSpeech + 1).filter((y) => y.speech) })
        from = -1
      }
      if (from < 0) from = i
      lastSpeech = i
    })
    if (from >= 0) out.push({ start: from, end: lastSpeech + 1, slots: this.rec.slice(from, lastSpeech + 1).filter((y) => y.speech) })
    return out
  }

  /** Did the customer and another nearby voice share this speech, about evenly? */
  private overlapIn(frames: Frame[]) {
    const s = this.o.session
    const voiced = frames.filter(voiceLike)
    if (voiced.length < SHORT * 4) return false
    let customer = 0
    let other = 0
    let windows = 0
    // (Half a window each step, written as a multiplication on purpose. The form screen's build can
    // rename SHORT to `of` when it shrinks the code, and its own parser reads `of/2` as the start
    // of a pattern and stops the build. `of*.5` it reads correctly.)
    for (let at = 0; at + SHORT <= voiced.length; at += SHORT * 0.5) {
      const j = s.judge(printOf(voiced.slice(at, at + SHORT)))
      windows++
      if (j.who === 'customer') customer++
      else if (j.who === 'other' && !j.far) other++
    }
    return other >= 3 && customer / windows >= 0.25 && other / windows >= 0.25
  }
}

function join(parts: Float32Array[][]) {
  const gap = new Float32Array(FRAME * 5) // a short silence between stretches
  const pieces = parts.flatMap((p, i) => (i ? [gap, ...p] : p))
  const out = new Float32Array(pieces.reduce((n, c) => n + c.length, 0))
  let at = 0
  for (const c of pieces) {
    out.set(c, at)
    at += c.length
  }
  return out
}

/** Bring quiet speech up to a steady level for the transcriber (never louder than clipping). */
function level(x: Float32Array) {
  let peak = 0
  let sum = 0
  for (let i = 0; i < x.length; i++) {
    peak = Math.max(peak, Math.abs(x[i]))
    sum += x[i] * x[i]
  }
  const rms = Math.sqrt(sum / Math.max(1, x.length))
  if (!rms || !peak) return x
  const gain = Math.min(10 ** ((-20 - 20 * Math.log10(rms)) / 20), 0.9 / peak, 20)
  if (gain <= 1) return x
  for (let i = 0; i < x.length; i++) x[i] *= gain
  return x
}
