import { FRAME, RATE } from '../focus/frames'
import { activeSession } from '../focus/session'
import { FocusedTurn, type TurnResult } from '../focus/turn'
import { noteHeard, stopHearing } from '../level'
import { Resampler } from './resample'
import { setSoundUse } from '../audioSession'

// Records one spoken answer from the microphone, focused on the customer (see ../focus/turn.ts):
// it starts when the customer speaks, stops when THEY pause, and leaves out other voices nearby
// and Assisa's own echo. Audio stays in memory on this device (16 kHz mono) and is never stored.

export type Recording = {
  /** Resolves with the customer's speech, or null if they didn't speak. */
  done: Promise<TurnResult | null>
  /** Finish now (the "stop" button). */
  stop: () => void
}

type Options = {
  onSpeechStart?: () => void
  /** Someone else spoke, and was left out; listening carries on for the customer. */
  onIgnored?: () => void
  silenceMs?: number
  maxMs?: number
  /** Give up if nobody starts speaking within this time. */
  waitMs?: number
  /** True while the assistant is still talking: only a clear cut-in by the customer starts a turn,
   *  and the waiting time starts once the assistant has finished. */
  hold?: () => boolean
  /** The customer tapped to speak: the voice at the screen is theirs (focus/turn.ts). */
  sure?: boolean
  /** The microphone is open and listening (the customer allowed it). */
  onOpen?: () => void
  /** Let the browser level the voice too. Off for the kiosk (how loud a voice arrives tells near
   *  from far); on for the form screen, where a phone's own levelling keeps a quiet voice heard. */
  autoGain?: boolean
  /** One microphone kept open across several recordings (hands-free). The recording only listens
   *  to it; the owner of the session closes it (`release`). Without it, the recording opens its
   *  own microphone and closes it when it ends. */
  mic?: MicSession
}

/** The microphone and the sound context that listens to it. */
type OpenMic = { stream: MediaStream; ctx: AudioContext; source: MediaStreamAudioSourceNode }

/** A microphone opened once and reused by one recording after another. A phone can ask for
 *  permission again every time a microphone is opened, so hands-free opens it once per form. */
export type MicSession = {
  /** The open microphone: opened by the first call, the same one after that. */
  open: (autoGain?: boolean) => Promise<OpenMic>
  /** Stop every track and close the sound context. The session cannot be used again. */
  release: () => void
}

export const canRecord = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

export function recordAnswer({ onSpeechStart, onIgnored, silenceMs = 1100, maxMs = 20000, waitMs = 9000, hold, sure, onOpen, autoGain = false, mic }: Options = {}): Recording {
  let finish: () => void = () => {}
  const done = new Promise<TurnResult | null>((resolve, reject) => {
    // The microphone is about to open: an iPhone records and plays together its own way (audioSession.ts).
    setSoundUse('listening')
    ;(mic ? mic.open(autoGain) : openMicrophone(autoGain))
      .then(({ stream, ctx, source }) => {
        // Opened after the tap, once the customer allowed the microphone: a browser may start it
        // paused, and a paused one never hands over a sound, so she would wait for ever.
        if ((ctx.state as AudioContextState) !== 'running') void ctx.resume().catch(() => {})
        // ScriptProcessor is old but simple and works everywhere; it only reads the samples.
        const node = ctx.createScriptProcessor(FRAME, 1, 1)
        const turn = new FocusedTurn({ session: activeSession(), silenceMs, maxMs, waitMs, hold, sure })
        let closed = false

        // What rate the browser actually gave us. Asking for 16 kHz is only a request: Safari (iOS
        // especially) ignores it and runs the microphone at the device's own rate, usually 44.1 or
        // 48 kHz. Everything in ../focus assumes 16 kHz, so the audio is brought to it first
        // (resample.ts) — otherwise she cut the customer off partway through a sentence and the
        // transcriber was handed audio playing three times too fast.
        const resampler = new Resampler(ctx.sampleRate)

        const close = (result: TurnResult | null, lost = false) => {
          if (closed) return
          closed = true
          node.disconnect()
          // A shared microphone stays open for the next recording: only this recording's listener
          // is taken off it. Its own microphone is closed completely.
          if (mic) {
            try {
              source.disconnect(node)
            } catch {
              // The shared microphone was released meanwhile.
            }
          }
          else closeMicrophone({ stream, ctx, source })
          stopHearing()
          setSoundUse('speaking')
          // The microphone was taken away: nothing it heard is kept, and the caller is told.
          if (lost) reject(new MicLost())
          else resolve(result)
        }
        finish = () => close(turn.stop())
        // A shared microphone that is taken away (unplugged, or the phone took it back) is closed by
        // its session, which also opens a fresh one for the next recording. This recording would
        // listen to nothing, so it ends now, throwing away what it heard.
        if (mic) stream.getAudioTracks().forEach((t) => t.addEventListener?.('ended', () => close(null, true)))

        const frame = new Float32Array(FRAME)
        node.onaudioprocess = (e) => {
          // The browser delivers its own block size, at its own rate. `resampler` turns it into
          // 16 kHz and queues it; a frame is analysed only when a whole one has arrived.
          const input = e.inputBuffer.getChannelData(0)
          // How loud it is, for the live circle (level.ts); only the loudness, never the sound.
          noteHeard(input)
          resampler.push(input)
          for (let f = resampler.next(frame); f && !closed; f = resampler.next(frame)) {
            const event = turn.push(f.slice())
            if (event === 'start') onSpeechStart?.()
            else if (event === 'ignored') onIgnored?.()
            else if (event === 'end') close(turn.result ?? null)
          }
        }
        source.connect(node)
        node.connect(ctx.destination) // required for processing to run; it outputs silence
        onOpen?.()
      })
      .catch((e) => {
        setSoundUse('speaking')
        reject(e)
      })
  })
  return { done, stop: () => finish() }
}

/** Ask for the microphone, and join it to a sound context.
 *  The browser's own echo cancellation and noise suppression first. Automatic gain is off by
 *  default: how loud a voice arrives tells near (the customer) from far (others), and turn.ts
 *  levels the speech itself before it is transcribed. */
async function openMicrophone(autoGain: boolean): Promise<OpenMic> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: autoGain } })
  const { ctx, source } = listenTo(stream)
  return { stream, ctx, source }
}

function closeMicrophone({ stream, ctx, source }: OpenMic) {
  try {
    source.disconnect()
  } catch {
    // Already apart.
  }
  stream.getTracks().forEach((t) => t.stop())
  Promise.resolve(ctx.close()).catch(() => {})
}

/** The shared microphone was let go of: not a refusal by the customer. */
export class MicReleased extends Error {
  constructor() {
    super('The microphone was released.')
    this.name = 'MicReleased'
  }
}

/** The shared microphone was taken away while a recording was listening to it. */
export class MicLost extends Error {
  constructor() {
    super('The microphone was taken away.')
    this.name = 'MicLost'
  }
}

/** A microphone kept for a whole form (see `MicSession`). */
export function createMicSession(): MicSession {
  let released = false
  let opening: Promise<OpenMic> | null = null
  return {
    open(autoGain = false) {
      if (released) return Promise.reject(new MicReleased())
      if (!opening) {
        const attempt: Promise<OpenMic> = openMicrophone(autoGain).then(
          (open) => {
            // Taken away (unplugged, or the phone took it back): the next recording asks again.
            open.stream.getAudioTracks().forEach((t) => t.addEventListener?.('ended', () => {
              if (opening === attempt) opening = null
              closeMicrophone(open)
            }))
            return open
          },
          (error) => {
            if (opening === attempt) opening = null
            throw error
          }
        )
        opening = attempt
      }
      return opening
    },
    release() {
      released = true
      const open = opening
      opening = null
      open?.then(closeMicrophone, () => {})
    },
  }
}

/** The microphone, through a sound context at 16 kHz where the browser allows it. Firefox refuses
 *  to join a microphone to a context at another rate than its own, so there the context runs at the
 *  device's rate instead, and the resampler brings it to 16 kHz like any other. */
function listenTo(stream: MediaStream): { ctx: AudioContext; source: MediaStreamAudioSourceNode } {
  const ctx = new AudioContext({ sampleRate: RATE })
  try {
    return { ctx, source: ctx.createMediaStreamSource(stream) }
  } catch {
    void ctx.close()
    const own = new AudioContext()
    return { ctx: own, source: own.createMediaStreamSource(stream) }
  }
}
