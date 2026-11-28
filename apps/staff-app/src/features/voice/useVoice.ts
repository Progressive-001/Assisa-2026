import { useCallback, useEffect, useRef, useState } from 'react'
import { getVoiceSettings, useVoiceSettings } from './settings'
import { isSelfPlaying } from '../kiosk/kiosk'
import { speakable } from './speakable'
import { canBrowserListen, listenWithBrowser } from './stt/browserStt'
import { ListeningUnavailable, transcribeCloud } from './stt/cloudStt'
import { askTwice, wordsWaitMs } from './stt/askTwice'
import type { Miss } from './missed'
import { listeningPause } from './refusal'
import { canRecord, recordAnswer } from './stt/micRecorder'
import type { Heard } from './focus/turn'
import { loadWhisper, transcribe, whisperStatus } from './stt/whisperClient'
import { pronunciationGuide } from '../language/nigerian'
import { styleFor } from './instructions'
import { canUse, playSpeech, prepareSpeech, probeVoice, voiceState, type Provider } from './tts/cloudTts'
import { clipId } from './tts/clipId'
import { isShipped } from './tts/shipped'
import { newSpeaker, pausePlayback, playChunk, resumePlayback, stopPlayback, voiceBusy } from './tts/player'
import { PIECE_RATE, readAloudReady } from './readAloud/clips'
import { canBrowserSpeak, freeVoiceBusy, pauseFreeVoice, resumeFreeVoice, speakFree, stopFreeVoice } from './tts/browserVoice'
import type { VoiceSettings } from './types'
import { mustStayOnDevice, privacyKnown } from '../privacy/bankMode'
import type { FormWords } from '../privacy/approvedLines'
import { oneVoiceSpeech } from './tts/oneVoice'
import { signedReplies } from '../assistant/converse'
import { hearsOnDevice, onDeviceWaitMs, slowOnDevice, type SlowCount } from './stt/onDevice'

// One hook for the assistant's voice and ears.
// - Speaking: the chosen cloud voice (OpenAI or Gemini); if it can't speak (not set up, offline, no
//   credit or allowance left), the other one if it can, else the free voice (the browser's own: in
//   Edge, Microsoft's Nigerian voices). Only with no voice at all is a message shown as text alone.
//   In Bank Privacy Mode (tts/oneVoice.ts): ONE voice, hers, and only her approved fixed lines. A
//   part with the customer's details in it is on the screen, and she says a safe line in its place
//   ("Your phone number is on the screen."). The browser's own voice is never used there: if her
//   voice can't speak, the message is shown as text only.
// - Listening: OpenAI (accurate), the browser's speech service, or Whisper (private, on this laptop).
//   In Bank Privacy Mode (features/privacy/bankMode.ts): Whisper only, on the device. Never OpenAI,
//   and never the browser's speech service (in Chrome it sends the recording to Google). While the
//   model is getting ready, where it can't run, or when it is too slow, nothing listens and the chat
//   is told (`cannot`), so she says so once and the customer types or taps.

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
/** `forms`: the form being filled in (its questions are fixed lines too, for Bank Privacy Mode). */
export type SpeakOptions = { keep?: boolean; names?: string[]; language?: 'en' | 'pcm'; forms?: readonly FormWords[] }

/** What the customer is about to say: listening waits longer for spelled details and is primed for them. */
/** `language`: the conversation's; listening on the device hears English only (stt/onDevice.ts). */
export type ListenOptions = { expect: string; patient: boolean; names: string[]; topic?: 'complaint' | 'form'; language?: 'en' | 'pcm' }

/** Listening while the assistant talks: `talking` says whether it still is; `onCutIn` runs when the customer starts speaking. */
/** Listening while Assisa talks: is she talking, she was cut in on, it heard nothing usable. */
type Along = { talking: () => boolean; onCutIn: () => void; onNothing?: () => void; onMissed?: (kind: Miss) => void }

/** How one answer is listened for. `onQuiet`: nobody spoke before listening gave up. `onMissed`:
 *  the customer spoke and it didn't get through (missed.ts): the chat says so aloud and listens
 *  again. `sure`: they tapped to speak, so the voice at the screen is theirs (focus/turn.ts). */
export type ListenHow = { patient?: boolean; along?: Along; onQuiet?: () => void; onMissed?: (kind: Miss) => void; sure?: boolean }

/** The words for a recording from OpenAI: asked for again, once, if the service fails or goes
 *  quiet, so a blip on the line never costs the customer their answer. A refusal (no credit, not
 *  set up) is final. */
const cloudWords = (hint?: ListenOptions) => async (audio: Float32Array) => {
  try {
    const words = await askTwice(
      (signal) => transcribeCloud(audio, hint, signal),
      wordsWaitMs(audio.length),
      (e) => e instanceof ListeningUnavailable,
    )
    lostInARow = 0
    return words
  } catch (e) {
    // Two answers running lost on the way: the service is in trouble. Where the browser can
    // listen, it stands in for a few minutes (as it does when the service refuses).
    if (!(e instanceof ListeningUnavailable) && ++lostInARow >= 2 && canBrowserListen) {
      lostInARow = 0
      restOpenaiListening('failing')
    }
    throw e
  }
}

/** Listening on the device (Whisper): the words for one recording. One that takes far too long is
 *  given up on (the customer is told their words were lost, and asked again); two running, and the
 *  device is too slow to hold a conversation by voice: nothing listens for the rest of the visit,
 *  and the customer types or taps. */
let slow: SlowCount = { inARow: 0, tooSlow: false }
const deviceWords = async (audio: Float32Array) => {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('listening on the device took too long')), onDeviceWaitMs(audio.length))
  })
  try {
    const words = await Promise.race([transcribe(audio), late])
    slow = slowOnDevice(slow, false)
    return words
  } catch (e) {
    slow = slowOnDevice(slow, true)
    throw e
  } finally {
    clearTimeout(timer)
  }
}
/** Can the device itself listen right now, in this language? */
const deviceReady = (language?: string) => hearsOnDevice(language) && !slow.tooSlow && whisperStatus.get().state === 'ready'

/** Would a customer be heard by voice here, in this language? Not where listening has to stay on the
 *  device and the device's listening doesn't know the language (Nigerian Pidgin): there the
 *  conversation is by typing and tapping from the start, rather than offer a microphone that can't
 *  follow them. */
export const voiceOffered = (language?: string) => canListen && (!mustStayOnDevice() || hearsOnDevice(language))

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

/** Until when OpenAI listening rests: it refused (the demo's hourly limit, no credit, not set up)
 *  or kept failing. The browser's listening stands in meanwhile. Every time the rest ends, one
 *  answer is risked to find out whether it is back, so a refusal that lasts (a limit, no credit)
 *  rests for long, and a busy moment only briefly. */
let openaiListenRestsUntil = 0
const openaiListenResting = () => Date.now() < openaiListenRestsUntil
const restOpenaiListening = (why: ListeningUnavailable['why'] | 'failing') => {
  openaiListenRestsUntil = Date.now() + (why === 'busy' ? 2 : why === 'failing' ? 5 : 30) * 60_000
}
/** Answers lost on the way to OpenAI, one after another. */
let lostInARow = 0
/** The browser's listening that closes sooner than this, with nothing heard, isn't working. */
const BROWSER_LISTEN_MIN_MS = 1500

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
  /** Stop listening and throw away whatever was being heard (the customer answered by touch). */
  const dropEars = useRef<(() => void) | null>(null)
  /** A listen that is waiting to learn whether this is Bank Privacy Mode (0: none is). */
  const askedToListen = useRef(0)
  /** The microphone opened to let the customer cut in while Assisa talks (listenAlong). */
  const alongEars = useRef<(() => void) | null>(null)
  /** Bank Privacy Mode: she has said once this visit that the staff can read the details out. */
  const staffAsked = useRef(false)
  /** What she'll say of a message prepared ahead, so the line said is the one already on its way. */
  const prepared = useRef(new Map<string, ReturnType<typeof oneVoiceSpeech> & { sent: { text: string; token: string }[] }>())
  /** What she says of a message in Bank Privacy Mode, and the signed replies in it (assistant/
   *  converse.ts) with their signatures, for the server to check. */
  const privateWords = useCallback((said: string, text: string, options: SpeakOptions, ahead = false) => {
    const kept = prepared.current.get(said)
    if (kept && !ahead) prepared.current.delete(said)
    if (kept) return kept
    const signed = signedReplies(text)
    const settings = getVoiceSettings()
    // Her pieces for "Read it to me" are all on this tablet, in the voice she speaks in: her first
    // "on the screen" line says she can read the details out herself.
    const readAloud = settings.provider === 'openai' && readAloudReady(options.language === 'pcm' ? 'pcm' : 'en', settings.openaiVoice)
    const found = oneVoiceSpeech(said, { forms: options.forms, names: options.names, language: options.language, firstOfVisit: !staffAsked.current, readAloud, generated: signed.map((r) => speakable(r.text)) })
    const spoken = { ...found, sent: signed.filter((r) => found.generated.includes(speakable(r.text))) }
    if (ahead) {
      if (prepared.current.size > 20) prepared.current.clear()
      prepared.current.set(said, spoken)
    }
    return spoken
  }, [])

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
      // Bank Privacy Mode: one voice, and only her approved fixed lines, with a safe line in place of
      // the customer's details (tts/oneVoice.ts). Nothing of theirs is sent, and no other voice speaks.
      const privateMode = mustStayOnDevice()
      let said = speakable(text)
      let sent: { text: string; token: string }[] = []
      if (privateMode) {
        const spoken = privateWords(said, text, options)
        if (spoken.replaced) staffAsked.current = true
        said = spoken.text
        sent = spoken.sent
        if (!said) return finished()
      }
      // A reply written for this moment is never kept, on the device or anywhere else.
      const keep = privateMode ? !sent.length : !!options.keep

      // The free voice: the browser's own. It plays outside this page, where the microphone's echo
      // cancelling can't take it out, so the customer can't cut in on it: listening waits until she
      // has finished her line. Never in Bank Privacy Mode: there is one voice there, hers.
      // True: it said the line (or was stopped). False: this browser has no voice that can say it.
      const free = async (): Promise<boolean> => {
        if (!canBrowserSpeak || privateMode) return false
        if (alongEars.current && alongEars.current === stopEars.current) stopEars.current()
        const result = await speakFree(said, () => run.current === token, begin, me)
        if (result === 'failed') return false
        if (result !== 'stopped') finished()
        return true
      }

      // The chosen voice, or the other cloud voice if only that one can speak now.
      let provider: Provider | undefined = canUse(settings.provider) ? settings.provider : (['openai', 'gemini'] as const).find(canUse)
      const language = options.language === 'pcm' ? 'pcm' : ''
      const pronounce = privateMode ? '' : pronunciationGuide(text, options.names ?? [])
      // No cloud voice just now (not set up, out of credit, resting): a line that ships as a recording
      // (the welcome) is still said in her own voice, from its file.
      if (!provider && keep && (await isShipped(clipId(SHIPPED_IN, voiceFor(settings, SHIPPED_IN), styleFor(said), pronounce, language, said)))) provider = SHIPPED_IN
      if (run.current !== token) return
      if (!provider) {
        // No voice at all: shown as text only.
        if (!(await free())) finished()
        return
      }
      const voice = provider

      // One clip per message, so the voice can carry its feeling across the whole message.
      const get = () => prepareSpeech(voice, said, styleFor(privateMode ? said : text), voiceFor(settings, voice), keep, pronounce, language, sent)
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
    [hush, me, privateWords],
  )

  /**
   * "Read it to me" (features/voice/readAloud): play a reading joined on the tablet from her recorded
   * pieces, in her voice, through the tablet's own audio output. Nothing is sent anywhere. Stopped
   * like any of her lines (hush: a tap, the customer speaking, a new line). 'stopped' if it was.
   */
  const readAloud = useCallback(
    async (sound: Float32Array): Promise<'done' | 'stopped'> => {
      hush()
      const token = run.current
      // Never over another part of the app's voice.
      for (let waited = 0; (voiceBusy(me) || freeVoiceBusy(me)) && waited < OTHER_VOICE_MS; waited += 100) {
        await sleep(100)
        if (run.current !== token) return 'stopped'
      }
      setSpeaking(true)
      pendingDone.current = () => {
        pendingDone.current = null
      }
      await playChunk(sound, PIECE_RATE, 0, me)
      if (run.current !== token) return 'stopped'
      pendingDone.current = null
      setSpeaking(false)
      return 'done'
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
    const said = speakable(text)
    const language = options.language === 'pcm' ? 'pcm' : ''
    // Bank Privacy Mode: only what she will say (approved fixed lines) is asked for.
    if (mustStayOnDevice()) {
      const spoken = privateWords(said, text, options, true)
      if (spoken.text) prepareSpeech(settings.provider, spoken.text, styleFor(spoken.text), voiceFor(settings, settings.provider), !spoken.sent.length, '', language, spoken.sent)
      return
    }
    prepareSpeech(settings.provider, said, styleFor(text), voiceFor(settings, settings.provider), !!options.keep, pronunciationGuide(text, options.names ?? []), language)
  }, [privateWords])

  const stop = useCallback(() => {
    askedToListen.current = 0
    stopEars.current?.()
  }, [])

  /** Stop listening, and drop what was heard so far rather than send it on: the customer has just
   *  typed or tapped their answer, so any sound half-heard meanwhile is not theirs to answer with. */
  const drop = useCallback(() => {
    askedToListen.current = 0
    ;(dropEars.current ?? stopEars.current)?.()
  }, [])

  /** Listen with the browser's speech service (also the stand-in when OpenAI listening is unavailable).
   *  The browser closes it by itself after a few quiet seconds. `onQuiet`: nobody spoke before it
   *  closed (the chat listens on; it used to stay closed until someone tapped the microphone).
   *  `onMissed`: it can't listen either (told once, aloud, by the chat; a blocked microphone has
   *  its own help on the screen). */
  const listenBrowser = useCallback((onFinal: OnHeard, onMissed?: (kind: Miss) => void, onQuiet?: () => void) => {
    setListening(true)
    const from = Date.now()
    let heardWords = false
    let failed = false
    let stopped = false
    let dropped = false
    let ended = false
    const stop = listenWithBrowser({
      onInterim: (text) => {
        setInterim(text)
        setHearing(!!text)
      },
      onFinal: (text) => {
        heardWords = true
        if (!dropped) onFinal(text)
      },
      onError: (message) => {
        failed = true
        setError(message)
        if (!/^Microphone access is blocked/.test(message)) onMissed?.('cannot')
      },
      onEnd: () => {
        ended = true
        setListening(false)
        setHearing(false)
        setInterim('')
        stopEars.current = null
        if (heardWords || failed || stopped) return
        // Closed the moment it opened: the browser can't listen here (opening it again would only
        // go round in circles). Otherwise nobody spoke: the chat listens on.
        if (Date.now() - from < BROWSER_LISTEN_MIN_MS) onMissed?.('cannot')
        else onQuiet?.()
      },
    })
    if (ended) return
    stopEars.current = () => {
      stopped = true
      stop()
    }
    dropEars.current = () => {
      dropped = true
      stopEars.current?.()
    }
  }, [])

  /** Record one answer from the microphone, then turn it into text with `toText`. */
  const listenRecorded = useCallback(
    (onFinal: OnHeard, toText: (audio: Float32Array) => Promise<string>, onUnavailable?: (why: ListeningUnavailable['why']) => void, { patient = false, along, onQuiet, onMissed, sure }: ListenHow = {}) => {
      /** The customer spoke and it didn't get through. Never silence: the chat is told, so she can
       *  say so aloud and listen again (a written notice alone is no use to someone who can't read). */
      const missed = (kind: Miss) => {
        if (along) return along.onMissed ? along.onMissed(kind) : along.onNothing?.()
        if (onMissed) return onMissed(kind)
        setError('Sorry, I didn’t catch that. Please try again, or type.')
      }
      // Spelled details (emails, digits) come with pauses: wait longer before deciding the customer has finished.
      const recording = recordAnswer({
        onSpeechStart: () => {
          setHearing(true)
          setInterim('Listening…')
          along?.onCutIn()
        },
        // Someone else spoke and was left out: Assisa keeps listening for the customer. (Counted:
        // if it keeps happening, it may be the customer speaking softly.)
        onIgnored: () => {
          setInterim('')
          ;(along ? along.onMissed : onMissed)?.('left-out')
        },
        silenceMs: patient ? 2400 : 1100,
        maxMs: patient ? 30000 : 20000,
        hold: along?.talking,
        sure,
      })
      setListening(true)
      stopEars.current = recording.stop
      let dropped = false
      dropEars.current = () => {
        dropped = true
        recording.stop()
      }
      recording.done
        .then(async (turn) => {
          setHearing(false)
          if (stopEars.current === recording.stop) stopEars.current = null
          // Dropped: the customer answered by touch meanwhile; nothing heard is sent on.
          if (dropped) return
          // Nobody spoke: say so (the chat decides whether to listen on, or rest).
          if (!turn) return along?.onNothing ? along.onNothing() : onQuiet?.()
          setInterim(UNDERSTANDING)
          let text: string
          try {
            text = cleanTranscript(await toText(turn.audio))
          } catch (e) {
            // The service says it can't listen for now (no credit, not set up): handled below.
            if (e instanceof ListeningUnavailable) throw e
            // Their words were lost on the way (the service failed, or went quiet). The microphone
            // is fine: this used to be shown as "microphone blocked", and she never listened again.
            return missed('lost')
          }
          if (text) {
            listeningPause.set(null)
            // Understood: this is how the customer sounds (learned for this conversation only).
            turn.commit()
            onFinal(text, turn.heard)
          }
          // A voice, but no words came of it (often only a noise).
          else missed('no-words')
        })
        .catch((e: unknown) => {
          setHearing(false)
          // The recording never started, or broke (no microphone, or not allowed): nothing is
          // listening any more. Without this, "listening" stayed on for good, with a "Listening…"
          // bubble left on the screen.
          if (stopEars.current === recording.stop) stopEars.current = null
          if (e instanceof ListeningUnavailable && onUnavailable) {
            onUnavailable(e.why)
            // The customer spoke, and the service refused their words: she says so aloud and
            // listens again with whatever stands in (this used to be a notice on the screen, and a
            // microphone left closed).
            return missed('lost')
          }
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
    // Bank Privacy Mode (or not known yet): on the device, or not at all.
    if (mustStayOnDevice()) return deviceReady(hint?.language) ? deviceWords : null
    if (settings.listen === 'openai') {
      return voiceState.get().configured?.openai && !openaiListenResting() ? cloudWords(hint) : null
    }
    if (settings.listen === 'whisper') return deviceReady() ? deviceWords : null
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
      // The free voice plays outside the page, so the microphone hears it whole; her own words coming
      // back are dropped after transcription (wordForWord). It used to keep the microphone shut while
      // that voice talked, which made her impossible to interrupt at all on those browsers.
      if (!toText || stopEars.current) return false
      setError(null)
      setInterim('')
      listenRecorded(
        onFinal,
        toText,
        (why) => {
          restOpenaiListening(why)
          setError(listeningPaused(why))
        },
        { patient: hint.patient, along },
      )
      alongEars.current = stopEars.current
      return true
    },
    [listenRecorded, recordedListening],
  )

  /** The microphone is open (listening, or waiting for the customer to cut in). */
  const earsOpen = useCallback(() => !!stopEars.current, [])

  /** Listen for one answer. `onQuiet`: nobody spoke before listening gave up (recorded listening).
   *  `more`: what to do when the customer spoke and it didn't get through, and whether they tapped
   *  to speak (ListenHow). */
  const listen = useCallback(
    (onFinal: OnHeard, hint?: ListenOptions, onQuiet?: () => void, more: Pick<ListenHow, 'onMissed' | 'sure'> = {}) => {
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
      // Not known yet whether this is Bank Privacy Mode (the server hasn't answered): ask first.
      // Nothing is sent anywhere on a guess. If it can't be reached, listening stays on the device.
      if (!privacyKnown() && voiceState.get().configured === null) {
        const asked = ++askedToListen.current
        void probeVoice().then(() => {
          if (askedToListen.current !== asked || stopEars.current) return
          askedToListen.current = 0
          listenRef.current?.(onFinal, hint, onQuiet, more)
        })
        return
      }
      const settings = getVoiceSettings()

      // Bank Privacy Mode: on the device only. Never OpenAI, never the browser's speech service.
      if (mustStayOnDevice()) {
        if (canRecord && deviceReady(hint?.language)) return listenRecorded(onFinal, deviceWords, undefined, { patient: !!hint?.patient, onQuiet, ...more })
        // Getting ready, not on this server yet, no microphone, too slow, or a language it doesn't
        // know: nothing listens. Said aloud, once (missed.ts), and the customer types or taps.
        if (hearsOnDevice(hint?.language) && !slow.tooSlow) loadWhisper(true)
        more.onMissed?.('cannot')
        return
      }

      if (settings.listen === 'openai') {
        if (voiceState.get().configured?.openai && canRecord && !openaiListenResting()) {
          return listenRecorded(
            onFinal,
            cloudWords(hint),
            (why) => {
              restOpenaiListening(why)
              setError(listeningPaused(why))
            },
            { patient: !!hint?.patient, onQuiet, ...more },
          )
        }
        // Not set up, or resting: the browser's listening instead.
        if (canBrowserListen) return listenBrowser(onFinal, more.onMissed, onQuiet)
      }

      if (settings.listen === 'browser' && canBrowserListen) return listenBrowser(onFinal, more.onMissed, onQuiet)

      // Private listening with Whisper.
      const status = whisperStatus.get()
      if (status.state !== 'ready' || slow.tooSlow) {
        loadWhisper()
        setError(
          status.state === 'loading'
            ? `Listening is getting ready (${Math.round(status.progress * 100)}%). Please type for now.`
            : 'Listening is getting ready. Please type for now, or try the microphone again in a moment.',
        )
        // Nothing can listen just now: said aloud, once (the notice alone is no use to someone
        // who can't read it).
        more.onMissed?.('cannot')
        return
      }
      listenRecorded(onFinal, deviceWords, undefined, { patient: !!hint?.patient, onQuiet, ...more })
    },
    [hush, listenBrowser, listenRecorded],
  )
  const listenRef = useRef<typeof listen | null>(null)
  listenRef.current = listen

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

  return { listening, speaking, hearing, interim, error, listen, listenAlong, earsOpen, stop, drop, speak, hush, pause, resume, prepare, readAloud }
}

/** Check which voice services are set up, and start downloading private listening if chosen, as soon as staff sign in. */
export function useVoicePreload() {
  const settings = useVoiceSettings()
  useEffect(() => {
    // Bank Privacy Mode: listening is on the device whatever was chosen, so its model is made ready
    // now (from this app's own server), not when the first customer speaks.
    void probeVoice().then(() => {
      if (mustStayOnDevice()) loadWhisper(true)
      else if (settings.listen === 'whisper') loadWhisper()
    })
  }, [settings.listen])
}
