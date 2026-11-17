import { useCallback, useEffect, useRef, useState } from 'react'
import { getVoiceSettings, useVoiceSettings } from './settings'
import { isSelfPlaying } from '../kiosk/kiosk'
import { speakable } from './speakable'
import { canBrowserListen, listenWithBrowser } from './stt/browserStt'
import { ListeningUnavailable, transcribeCloud } from './stt/cloudStt'
import { listeningPause } from './refusal'
import { canRecord, recordAnswer } from './stt/micRecorder'
import type { Heard } from './focus/turn'
import { loadWhisper, transcribe, whisperStatus } from './stt/whisperClient'
import { pronunciationGuide } from '../language/nigerian'
import { styleFor } from './tone'
import { canUse, playSpeech, prepareSpeech, probeVoice, voiceState, type Provider } from './tts/cloudTts'
import { clipId } from './tts/clipId'
import { isShipped } from './tts/shipped'
import { newSpeaker, pausePlayback, resumePlayback, stopPlayback, voiceBusy } from './tts/player'
import { canBrowserSpeak, freeVoiceBusy, freeVoiceSpeaking, pauseFreeVoice, resumeFreeVoice, speakFree, stopFreeVoice } from './tts/browserVoice'
import type { VoiceSettings } from './types'

// One hook for the assistant's voice and ears.
// - Speaking: the chosen cloud voice (OpenAI or Gemini); if it can't speak (not set up, offline, no
//   credit or allowance left), the other one if it can, else the free voice (the browser's own: in
//   Edge, Microsoft's Nigerian voices). Only with no voice at all is a message shown as text alone.
// - Listening: OpenAI (accurate), the browser's speech service, or Whisper (private, on this laptop).

export const canSpeak = typeof window !== 'undefined' && typeof AudioContext !== 'undefined'
export const canListen = canBrowserListen || canRecord
/** Shown in the customer's bubble while their recording is turned into text. */
export const UNDERSTANDING = 'Understanding…'

/** The voice streams from the internet; a few seconds to start is normal (the typing dots cover it).
 *  On a slow line it can take much longer: she waits rather than skip the line. */
const START_WAIT_MS = 20000
/** About how many characters a second Assisa says (for how much audio to hold on a slow line). */
const CHARS_PER_SECOND = 14
/** The longest she waits for another part of the app to finish talking before she starts. */
const OTHER_VOICE_MS = 30000
/** Picking a line up after a dropped connection: this much of what was said is said again, so no
 *  word is lost at the join. */
const REWIND_S = 0.5
const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))

/** Options for one message. `keep`: it holds no personal details, so its audio may be kept on this laptop.
 *  `names`: the customer's name, so the voice says it the Nigerian way. */
/** `language`: the conversation's, so a Pidgin line is said with a Pidgin accent. */
export type SpeakOptions = { keep?: boolean; names?: string[]; language?: 'en' | 'pcm' }

/** What the customer is about to say: listening waits longer for spelled details and is primed for them. */
export type ListenOptions = { expect: string; patient: boolean; names: string[]; topic?: 'complaint' | 'form' }

/** Listening while the assistant talks: `talking` says whether it still is; `onCutIn` runs when the customer starts speaking. */
/** Listening while Assisa talks: is she talking, she was cut in on, it heard nothing usable. */
type Along = { talking: () => boolean; onCutIn: () => void; onNothing?: () => void }

/** What the customer said, and what listening knew about who said it (only for recorded listening). */
export type OnHeard = (text: string, heard?: Heard) => void

/** Whisper sometimes "hears" sound effects in silence, like "[BLANK_AUDIO]" or "(music)". */
const cleanTranscript = (text: string) => text.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim()

const voiceFor = (s: VoiceSettings, p: Provider) => (p === 'openai' ? s.openaiVoice : s.geminiVoice)
/** The voice service the shipped recordings were made with (public/voice, scripts/record-voice.mjs). */
const SHIPPED_IN: Provider = 'openai'

/** What the customer sees when listening can't work just now. Why (a provider, credit, a limit) is
 *  for staff only, in the staff panel: it's not the customer's concern. */
const COULDNT_HEAR = 'I couldn’t hear that just now. Tap the microphone to try again, or type your answer.'
const listeningPaused = (why: ListeningUnavailable['why']) => {
  listeningPause.set(why)
  return COULDNT_HEAR
}

/** When OpenAI listening last refused (no credit, not set up); the browser's listening stands in for a while. */
let openaiListenRestingAt = 0
const OPENAI_LISTEN_REST_MS = 5 * 60_000

export function useVoice() {
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  /** The customer is speaking right now (their voice was heard, and the turn hasn't ended). */
  const [hearing, setHearing] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState<string | null>(null)
  const run = useRef(0) // bumps on every new speech or stop, so stale audio is ignored
  // This voice's own name at the speaker: stopping it never stops another part of the app's voice.
  const [me] = useState(newSpeaker)
  const pendingDone = useRef<(() => void) | null>(null) // the current speech's "finished" callback
  const stopEars = useRef<(() => void) | null>(null)
  /** The microphone opened to let the customer cut in while Assisa talks (listenAlong). */
  const alongEars = useRef<(() => void) | null>(null)

  const hush = useCallback(() => {
    run.current++
    stopPlayback(me)
    stopFreeVoice(me)
    // Stopped while holding her breath: the speaker is free again.
    resumePlayback()
    resumeFreeVoice()
    setSpeaking(false)
    // Whoever was waiting for this speech to end gets told now, so nothing stays stuck.
    const done = pendingDone.current
    pendingDone.current = null
    done?.()
  }, [me])

  /** Speak one message. `onStart` fires when the voice begins; `onDone` when it ends, or at once if it can't speak. */
  const speak = useCallback(
    async (texts: string[], onDone?: () => void, onStart?: () => void, options: SpeakOptions = {}) => {
      hush()
      const token = run.current
      const text = texts.join(' ').trim()
      let started = false
      const begin = () => {
        if (run.current !== token || started) return
        started = true
        setSpeaking(true)
        onStart?.()
      }
      const settle = () => {
        pendingDone.current = null
        onDone?.()
      }
      pendingDone.current = settle
      const finished = () => {
        if (run.current !== token) return
        setSpeaking(false)
        settle()
      }
      if (!text) return finished()
      if (voiceState.get().configured === null) await probeVoice()
      if (run.current !== token) return
      // One speaker for the whole page: while another part of the app is still talking (a screen being
      // read, the conversation), wait for it to finish. Never talk over it, and never cut it off.
      for (let waited = 0; (voiceBusy(me) || freeVoiceBusy(me)) && waited < OTHER_VOICE_MS; waited += 100) {
        await sleep(100)
        if (run.current !== token) return
      }
      const settings = getVoiceSettings()
      const said = speakable(text)

      // The free voice: the browser's own. It plays outside this page, where the microphone's echo
      // cancelling can't take it out, so the customer can't cut in on it: listening waits until she
      // has finished her line.
      // True: it said the line (or was stopped). False: this browser has no voice that can say it.
      const free = async (): Promise<boolean> => {
        if (!canBrowserSpeak) return false
        if (alongEars.current && alongEars.current === stopEars.current) stopEars.current()
        const result = await speakFree(said, () => run.current === token, begin, me)
        if (result === 'failed') return false
        if (result !== 'stopped') finished()
        return true
      }

      // The chosen voice, or the other cloud voice if only that one can speak now.
      let provider: Provider | undefined = canUse(settings.provider) ? settings.provider : (['openai', 'gemini'] as const).find(canUse)
      const pronounce = pronunciationGuide(text, options.names ?? [])
      const language = options.language === 'pcm' ? 'pcm' : ''
      // No cloud voice just now (not set up, out of credit, resting): a line that ships as a recording
      // (the welcome) is still said in her own voice, from its file.
      if (!provider && options.keep && (await isShipped(clipId(SHIPPED_IN, voiceFor(settings, SHIPPED_IN), styleFor(text), pronounce, language, said)))) provider = SHIPPED_IN
      if (run.current !== token) return
      if (!provider) {
        // No voice at all: shown as text only.
        if (!(await free())) finished()
        return
      }
      const voice = provider

      // One clip per message, so the voice can carry its feeling across the whole message.
      const get = () => prepareSpeech(voice, said, styleFor(text), voiceFor(settings, voice), !!options.keep, pronounce, language)
      const play = async (from = 0) => {
        const clip = get()
        const result = await playSpeech(clip, () => run.current === token, begin, START_WAIT_MS, said.length / CHARS_PER_SECOND, { owner: me, from })
        return { result, played: clip.played ?? 0 }
      }
      let { result, played } = await play()
      // A line is never skipped lightly. It didn't come (slow, or the connection dropped) before she
      // began: ask again. It was cut after she began: pick it up from where it stopped.
      for (let tries = 0; tries < 2 && run.current === token; tries++) {
        if (result === 'cut') ({ result, played } = await play(Math.max(0, played - REWIND_S)))
        else if (result === 'failed' && !started && canUse(voice)) ({ result, played } = await play())
        else break
      }
      // Still nothing from this voice (or the browser is holding its sound): the free voice says it.
      if ((result === 'failed' || result === 'slow' || result === 'held') && run.current === token && !started) {
        if (await free()) return
        // The browser has no voice either. Hers was only slow: wait for it, rather than leave the line unsaid.
        if (result === 'slow' && run.current === token) ({ result } = await play())
      }
      if (result !== 'stopped') finished()
    },
    [hush, me],
  )

  /** Hold her breath exactly where she is (a voice started, and it isn't known yet whether it was the
   *  customer): nothing of the line is lost. `resume` carries on from the same word. */
  const pause = useCallback(() => {
    pausePlayback()
    pauseFreeVoice()
    setSpeaking(false)
  }, [])
  const resume = useCallback(() => {
    resumePlayback()
    resumeFreeVoice()
    if (pendingDone.current) setSpeaking(true)
  }, [])

  /** Start preparing a message's audio before it is spoken, so it plays sooner. */
  const prepare = useCallback(async (text: string, options: SpeakOptions = {}) => {
    // Not known yet which voices are set up (the first screen): find out, so the lines are on their
    // way before she needs them, also on a slow connection.
    if (voiceState.get().configured === null) await probeVoice()
    const settings = getVoiceSettings()
    if (!canUse(settings.provider)) return
    prepareSpeech(settings.provider, speakable(text), styleFor(text), voiceFor(settings, settings.provider), !!options.keep, pronunciationGuide(text, options.names ?? []), options.language === 'pcm' ? 'pcm' : '')
  }, [])

  const stop = useCallback(() => stopEars.current?.(), [])

  /** Listen with the browser's speech service (also the stand-in when OpenAI listening is unavailable). */
  const listenBrowser = useCallback((onFinal: OnHeard) => {
    setListening(true)
    stopEars.current = listenWithBrowser({
      onInterim: (text) => {
        setInterim(text)
        setHearing(!!text)
      },
      onFinal,
      onError: setError,
      onEnd: () => {
        setListening(false)
        setHearing(false)
        setInterim('')
        stopEars.current = null
      },
    })
  }, [])

  /** Record one answer from the microphone, then turn it into text with `toText`. */
  const listenRecorded = useCallback(
    (onFinal: OnHeard, toText: (audio: Float32Array) => Promise<string>, onUnavailable?: (why: ListeningUnavailable['why']) => void, patient = false, along?: Along, onQuiet?: () => void) => {
      // Spelled details (emails, digits) come with pauses: wait longer before deciding the customer has finished.
      const recording = recordAnswer({
        onSpeechStart: () => {
          setHearing(true)
          setInterim('Listening…')
          along?.onCutIn()
        },
        // Someone else spoke and was left out: Assisa keeps listening for the customer.
        onIgnored: () => setInterim(''),
        silenceMs: patient ? 2400 : 1100,
        maxMs: patient ? 30000 : 20000,
        hold: along?.talking,
      })
      setListening(true)
      stopEars.current = recording.stop
      recording.done
        .then(async (turn) => {
          setHearing(false)
          if (stopEars.current === recording.stop) stopEars.current = null
          // Nobody spoke: say so (the chat decides whether to listen on, or rest).
          if (!turn) return along?.onNothing ? along.onNothing() : onQuiet?.()
          setInterim(UNDERSTANDING)
          const text = cleanTranscript(await toText(turn.audio))
          if (text) {
            listeningPause.set(null)
            // Understood: this is how the customer sounds (learned for this conversation only).
            turn.commit()
            onFinal(text, turn.heard)
          }
          // Listening in the background while Assisa talks hears noise too: only a missed answer the
          // customer meant to give (they pressed the microphone, or it was their turn) is reported.
          else if (along) along.onNothing?.()
          else setError('Sorry, I didn’t catch that. Please try again, or type.')
        })
        .catch((e: unknown) => {
          setHearing(false)
          // The recording never started, or broke (no microphone, or not allowed): nothing is
          // listening any more. Without this, "listening" stayed on for good, with a "Listening…"
          // bubble left on the screen.
          if (stopEars.current === recording.stop) stopEars.current = null
          if (e instanceof ListeningUnavailable && onUnavailable) return onUnavailable(e.why)
          setError('Microphone access is blocked, or the recording failed. Allow the microphone, or type instead.')
        })
        .finally(() => {
          // A newer recording may already be listening (the customer can answer, then cut in again).
          if (stopEars.current) return
          setListening(false)
          setInterim('')
        })
    },
    [],
  )

  /** How OpenAI (or private) listening would turn speech into text now, or null if it can't. */
  const recordedListening = useCallback((hint?: ListenOptions) => {
    const settings = getVoiceSettings()
    if (!canRecord) return null
    if (settings.listen === 'openai') {
      const resting = Date.now() - openaiListenRestingAt < OPENAI_LISTEN_REST_MS
      return voiceState.get().configured?.openai && !resting ? (audio: Float32Array) => transcribeCloud(audio, hint) : null
    }
    if (settings.listen === 'whisper') return whisperStatus.get().state === 'ready' ? transcribe : null
    return null
  }, [])

  /**
   * Listen while the assistant is still talking, so the customer can cut in like with a person.
   * When they start speaking, `onCutIn` runs (the chat stops the voice) and their words are heard.
   * Only with OpenAI or private listening (the browser's listening would hear the assistant itself).
   * Returns false when that isn't possible; the chat then listens after the assistant finishes.
   */
  const listenAlong = useCallback(
    (onFinal: OnHeard, hint: ListenOptions, along: Along) => {
      const toText = recordedListening(hint)
      if (!toText || stopEars.current || freeVoiceSpeaking()) return false
      setError(null)
      setInterim('')
      listenRecorded(
        onFinal,
        toText,
        (why) => {
          openaiListenRestingAt = Date.now()
          setError(listeningPaused(why))
        },
        hint.patient,
        along,
      )
      alongEars.current = stopEars.current
      return true
    },
    [listenRecorded, recordedListening],
  )

  /** The microphone is open (listening, or waiting for the customer to cut in). */
  const earsOpen = useCallback(() => !!stopEars.current, [])

  /** Listen for one answer. `onQuiet`: nobody spoke before listening gave up (recorded listening). */
  const listen = useCallback(
    (onFinal: OnHeard, hint?: ListenOptions, onQuiet?: () => void) => {
      /*
       * The kiosk's demo, playing itself on the website, never opens a microphone. A browser asks the
       * visitor for permission the moment one does, and this walkthrough is answering with the demo's
       * own words: there is nothing to hear, and the prompt would be a demand on someone watching a
       * page. (A kiosk in a bank, where a person is standing at it, does listen.)
       */
      if (isSelfPlaying()) return
      hush() // never listen to ourselves
      stopEars.current?.()
      setError(null)
      setInterim('')
      const settings = getVoiceSettings()

      if (settings.listen === 'openai') {
        const resting = Date.now() - openaiListenRestingAt < OPENAI_LISTEN_REST_MS
        if (voiceState.get().configured?.openai && canRecord && !resting) {
          return listenRecorded(
            onFinal,
            (audio) => transcribeCloud(audio, hint),
            (why) => {
              openaiListenRestingAt = Date.now()
              setError(listeningPaused(why))
            },
            !!hint?.patient,
            undefined,
            onQuiet,
          )
        }
        // Not set up: the browser's listening instead.
        if (canBrowserListen) return listenBrowser(onFinal)
      }

      if (settings.listen === 'browser' && canBrowserListen) return listenBrowser(onFinal)

      // Private listening with Whisper.
      const status = whisperStatus.get()
      if (status.state !== 'ready') {
        loadWhisper()
        setError(
          status.state === 'loading'
            ? `Listening is getting ready (${Math.round(status.progress * 100)}%). Please type for now.`
            : 'Listening is getting ready. Please type for now, or try the microphone again in a moment.',
        )
        return
      }
      listenRecorded(onFinal, transcribe, undefined, !!hint?.patient, undefined, onQuiet)
    },
    [hush, listenBrowser, listenRecorded],
  )

  // Stop everything when the screen goes away.
  useEffect(
    () => () => {
      run.current++
      stopPlayback(me)
      stopFreeVoice(me)
      resumePlayback()
      stopEars.current?.()
    },
    [me],
  )

  return { listening, speaking, hearing, interim, error, listen, listenAlong, earsOpen, stop, speak, hush, pause, resume, prepare }
}

/** Check which voice services are set up, and start downloading private listening if chosen, as soon as staff sign in. */
export function useVoicePreload() {
  const settings = useVoiceSettings()
  useEffect(() => {
    void probeVoice()
    if (settings.listen === 'whisper') loadWhisper()
  }, [settings.listen])
}
