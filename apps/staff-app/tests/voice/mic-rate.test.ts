import { describe, expect, it } from 'vitest'
import { FRAME, RATE } from '../../src/features/voice/focus/frames'
import { FocusedTurn } from '../../src/features/voice/focus/turn'
import { FocusSession } from '../../src/features/voice/focus/session'
import { framesAt16k } from '../../src/features/voice/stt/resample'
import { clip, mix, secondsOf } from './room'

// The microphone does not always give us 16 kHz. Asking for it is only a request: Chrome usually
// grants it, Safari (and iOS especially) ignores it and runs at 44.1 or 48 kHz. These tests feed the
// real speech fixtures at those rates, through the same resampler the microphone uses, and check
// that a turn is heard the same length and in the same place as at 16 kHz.
//
// Found in the field: a live demo on Sunday where she seemed not to listen at all. Handed 48 kHz
// samples raw, the frame is 10.7 ms instead of 32 ms, so the 1.1 s silence came after 0.37 s of
// audio and she cut the speaker off mid-sentence — then the audio she kept played three times too
// fast, which the transcriber could not make words from. The old tests could never see it: every one
// of them fed exactly 16 kHz.

/** A recording as the browser would hand it over at `rate`: the fixture, resampled up. */
function recordAt(samples: Float32Array, rate: number) {
  if (rate === RATE) return samples
  const n = Math.round((samples.length * rate) / RATE)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const pos = (i * RATE) / rate
    const i0 = Math.floor(pos)
    const i1 = Math.min(samples.length - 1, i0 + 1)
    out[i] = samples[i0] + (samples[i1] - samples[i0]) * (pos - i0)
  }
  return out
}

/** Exactly what micRecorder.ts does: the browser's blocks go in, 16 kHz frames come out. */
function throughMicrophone(audio: Float32Array, rate: number, blockSize = 128) {
  return framesAt16k(audio, rate, blockSize)
}

/** One turn, fed frame by frame, as the recording loop does. */
function listen(frames: Float32Array[]) {
  const turn = new FocusedTurn({ session: new FocusSession(), waitMs: 9000 })
  const events: string[] = []
  let kept: Float32Array | null = null
  for (const f of frames) {
    const e = turn.push(f)
    if (e) events.push(e)
    if (e === 'end') break
  }
  if (turn.result) kept = turn.result.audio
  return { events, kept }
}

const SPEECH = () => mix(8, [clip('zira-story'), 0.4])

describe('the microphone at a rate the browser chose, not the one we asked for', () => {
  it('16 kHz is passed through untouched (no work, no drift)', () => {
    const audio = SPEECH()
    const frames = throughMicrophone(audio, RATE)
    // Every sample, in order: the passthrough must not resample at all.
    const flat = new Float32Array(frames.length * FRAME)
    frames.forEach((f, i) => flat.set(f, i * FRAME))
    for (let i = 0; i < flat.length; i++) expect(flat[i]).toBe(audio[i])
  })

  it('48 kHz (Safari / iOS) is heard for as long as at 16 kHz', () => {
    const audio = SPEECH()
    const at16 = listen(throughMicrophone(audio, RATE))
    const at48 = listen(throughMicrophone(recordAt(audio, 48000), 48000))

    expect(at48.events).toContain('start')
    expect(at48.events).toContain('end')
    expect(at48.kept).not.toBeNull()
    // Within a twentieth of a second of the 16 kHz result: the same words, not a fragment.
    const diff = Math.abs(secondsOf(at48.kept!) - secondsOf(at16.kept!))
    expect(diff).toBeLessThan(0.05)
    // And the old bug, for the record: raw 48 kHz kept about a third of it.
    expect(secondsOf(at48.kept!)).toBeGreaterThan(secondsOf(at16.kept!) * 0.9)
  })

  it('44.1 kHz is heard for as long as at 16 kHz', () => {
    const audio = SPEECH()
    const at16 = listen(throughMicrophone(audio, RATE))
    const at44 = listen(throughMicrophone(recordAt(audio, 44100), 44100))
    expect(secondsOf(at44.kept!)).toBeGreaterThan(secondsOf(at16.kept!) * 0.9)
  })

  it('a browser block size of 1024 and of 128 give the same audio', () => {
    const audio = recordAt(SPEECH(), 48000)
    const small = throughMicrophone(audio, 48000, 128)
    const big = throughMicrophone(audio, 48000, 1024)
    // Blocks fall differently, but the stream of frames must be the same length.
    expect(Math.abs(small.length - big.length)).toBeLessThanOrEqual(2)
    for (let i = 0; i < Math.min(small.length, big.length); i += 97) {
      expect(Math.abs(small[i][0] - big[i][0])).toBeLessThan(0.05)
    }
  })

  it('the pitch a 48 kHz stream reports is a real voice pitch, not one three octaves off', () => {
    // The old failure in one assertion: the analyser looks for 70–400 Hz using 16 kHz lags.
    const audio = recordAt(clip('zira-name'), 48000)
    const frames = throughMicrophone(audio, 48000)
    const turn = new FocusedTurn({ session: new FocusSession(), waitMs: 9000 })
    let started = false
    for (const f of frames) if (turn.push(f) === 'start') { started = true; break }
    expect(started).toBe(true)
  })

  it('the stream comes out at 16 kHz however long the source is', () => {
    for (const rate of [44100, 48000, 96000]) {
      const audio = recordAt(SPEECH(), rate)
      const frames = framesAt16k(audio, rate)
      // Within one frame of the right number of 32 ms frames.
      expect(Math.abs(frames.length - audio.length / rate / (FRAME / RATE))).toBeLessThanOrEqual(1)
    }
  })
})
