import { FRAME, RATE } from '../focus/frames'
import { activeSession } from '../focus/session'
import { FocusedTurn, type TurnResult } from '../focus/turn'
import { noteHeard, stopHearing } from '../level'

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
}

export const canRecord = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

export function recordAnswer({ onSpeechStart, onIgnored, silenceMs = 1100, maxMs = 20000, waitMs = 9000, hold }: Options = {}): Recording {
  let finish: () => void = () => {}
  const done = new Promise<TurnResult | null>((resolve, reject) => {
    navigator.mediaDevices
      // The browser's own echo cancellation and noise suppression first. Automatic gain is off: how
      // loud a voice arrives tells near (the customer) from far (others), and turn.ts levels the
      // speech itself before it is transcribed.
      .getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: false } })
      .then((stream) => {
        const ctx = new AudioContext({ sampleRate: RATE })
        const source = ctx.createMediaStreamSource(stream)
        // ScriptProcessor is old but simple and works everywhere; it only reads the samples.
        const node = ctx.createScriptProcessor(FRAME, 1, 1)
        const turn = new FocusedTurn({ session: activeSession(), silenceMs, maxMs, waitMs, hold })
        let closed = false

        const close = (result: TurnResult | null) => {
          if (closed) return
          closed = true
          node.disconnect()
          source.disconnect()
          stream.getTracks().forEach((t) => t.stop())
          void ctx.close()
          stopHearing()
          resolve(result)
        }
        finish = () => close(turn.stop())

        node.onaudioprocess = (e) => {
          const frame = e.inputBuffer.getChannelData(0)
          // How loud it is, for the live circle (level.ts); only the loudness, never the sound.
          noteHeard(frame)
          const event = turn.push(frame)
          if (event === 'start') onSpeechStart?.()
          else if (event === 'ignored') onIgnored?.()
          else if (event === 'end') close(turn.result ?? null)
        }
        source.connect(node)
        node.connect(ctx.destination) // required for processing to run; it outputs silence
      })
      .catch(reject)
  })
  return { done, stop: () => finish() }
}
