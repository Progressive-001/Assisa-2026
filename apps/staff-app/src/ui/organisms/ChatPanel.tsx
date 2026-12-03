import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { formOf, isComplaint } from '../../data/forms'
import { getVoiceSettings, setVoiceSettings, useVoiceSettings } from '../../features/voice/settings'
import { canListen, canSpeak, UNDERSTANDING, useVoice, type OnHeard } from '../../features/voice/useVoice'
import { focusOn, forgetVoices } from '../../features/voice/focus/session'
import VoiceAudition from './VoiceAudition'
import GuestAvatar from '../atoms/GuestAvatar'
import ScrollRail from '../atoms/ScrollRail'
import VoiceSettings from './VoiceSettings'
import CaseCard from '../molecules/CaseCard'
import { awaitingCustomer, heardNothing, listeningHint, micAllowed, quickReplies, readbackCard } from '../../features/assistant/agent'
import { isGuest } from '../../features/guest/guest'
import { isKiosk, isSelfPlaying } from '../../features/kiosk/kiosk'
import { hideDetails, privateDetails, saidOnScreen } from '../../features/kiosk/reveal'
import { useRevealed } from '../../features/kiosk/useReveal'
import ShowDetails from '../molecules/ShowDetails'
import ReadItToMe from '../molecules/ReadItToMe'
import { loadPieces, piecesReady, readAloudReady } from '../../features/voice/readAloud/clips'
import { readOut } from '../../features/voice/readAloud/readOut'
import { cardDetails, latestDetails } from '../../features/voice/readAloud/details'
import { asksToHear, asksToStop } from '../../features/assistant/readItAsk'
import { turnOf, turnWords } from '../../features/voice/liveTurn'
import { keepable } from '../../features/voice/keepable'
import { isEcho, wordForWord } from '../../features/voice/echo'
import { cutInOn } from '../../features/voice/cutIn'
import { pointAt, type PointAt } from '../../features/assistant/pointAt'
import PointTag from '../atoms/PointTag'
import { heardAgain, noMisses, onMiss, type Miss } from '../../features/voice/missed'
import { mustStayOnDevice } from '../../features/privacy/bankMode'
import { useStoreValue } from '../../features/voice/modelStatus'
import { whisperStatus } from '../../features/voice/stt/whisperClient'
import { restDue } from '../../features/voice/rest'
import { troubleSaid } from '../../features/voice/trouble'
import { outboxDue, type Outbox } from '../../features/guest/outbox'
import { removedKindly } from '../../features/language/removed'
import { useStore } from '../../app/store'
import type { AssistedRequest } from '../../types'
import TurnLine, { type LiveState } from '../atoms/TurnLine'
import MicBlocked from '../atoms/MicBlocked'
import { choicesSaid } from '../../features/assistant/choicesSaid'
import { linesFor } from '../../features/language/lines'

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms))
/** How long the answers stay lit after they appear, and what she pointed at after her turn. */
const REPLIES_LIT_MS = 6000
const POINT_MS = 10000

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

type Who = 'assistant' | 'customer'

/**
 * When the customer's answer may come. The kiosk's demo plays itself from the landing page, and its
 * script has to wait for *her* turn to finish before it sends the next line: without this it was
 * answering in about a second, before her question had finished appearing, so the two crossed over.
 *
 * A store's `converse` runs through `waitForAssisa`, which resolves when the last line she said has
 * been shown and has sat on the screen for a moment — the time a person takes to read it.
 */
let assisaDone = () => {}
const assisaIdle = new Promise<void>((resolve) => {
  assisaDone = resolve
})
/**
 * How long a line she has just said stays on screen before the demo answers it: the time a person
 * takes to read it. Shorter when there is no voice at all (the demo on the website, its sound off),
 * where nothing has to finish being spoken and the walkthrough already waits for each line.
 */
const readMs = () => (isSelfPlaying() && !getVoiceSettings().sound ? 700 : 1400)

/** Wait for her turn to finish: her last line shown, and time enough to read it. */
export function waitForAssisa(): Promise<void> {
  return new Promise((resolve) => {
    assisaIdle.then(() => {
      const me = assisaDone
      window.setTimeout(() => {
        // Only the wait that is still the latest one resolves the next caller.
        if (me === assisaDone) resolve()
        else waitForAssisa().then(resolve)
      }, readMs())
    })
  })
}
/** One line in the chat: who it's from, and what it shows. */
type Line = { key: string; from: Who; className?: string; label?: string; body: ReactNode }

/** Who said it, at the end of each run of messages: Assisa's "A", or the customer's picture.
 *  While that person is talking, a small sound wave moves under their picture. */
function Speaker({ from, talking }: { from: Who; talking: boolean }) {
  return (
    <span className={`msg-avatar is-${from === 'assistant' ? 'assisa' : 'customer'}${talking ? ' is-talking' : ''}`} aria-hidden="true">
      {from === 'assistant' ? 'A' : <GuestAvatar size={30} label="You" />}
      {talking && (
        <span className="mini-wave">
          <i /><i /><i /><i /><i />
        </span>
      )}
    </span>
  )
}

// The customer's side: a conversation with the Assisa assistant (light, large: design system Mode B).
// Assistant messages arrive one at a time, each after a short "typing" pause, like a person.
// With sound on, a bubble appears the moment Assisa starts saying it.
export type { Outbox } from '../../features/guest/outbox'

export default function ChatPanel({ request, locked = false, outbox, lead, help, tool, footer, seenUpTo = 0, onHerTurn, onCustomerVoice, layout = 'thread' }: {
  request: AssistedRequest
  /** No more answers (a guest's demo is over). */
  locked?: boolean
  outbox?: Outbox
  /** What came before, at the top of the same thread (the kiosk's Design B: Assisa's own questions). */
  lead?: ReactNode
  /** Just above the typing box (the kiosk demo: the made-up details to tap). */
  help?: ReactNode
  /** A small control in the typing row, before "Send" (the demo's made-up details). */
  tool?: ReactNode
  /** In place of the typing box (the kiosk demo, once the form is confirmed). */
  footer?: ReactNode
  /** Messages up to this id were already seen and heard (back on this screen): not read again. */
  seenUpTo?: number
  /** Told while it is her turn (she has lines still to say), and when it ends: so a screen never
   *  moves on while she is mid-sentence. */
  onHerTurn?: (hers: boolean) => void
  /** The customer's voice is heard (true), or has just stopped (false): someone is at the screen
   *  (so the kiosk doesn't ask "are you still there?" of a customer in the middle of a long answer). */
  onCustomerVoice?: (hearing: boolean) => void
  /**
   * `paper`: the form is the screen, so the conversation gives up its half of it. The talk is one
   * strip — the line she is saying now, or the question you are answering — with the answers to tap
   * and the way to speak kept underneath. What came before is a tap away in the strip, not a column
   * beside the paper (the kiosk's form screen, which is the whole point of the screen: watching the
   * form fill in).
   */
  layout?: 'thread' | 'paper'
}) {
  const { converse, say } = useStore()
  const voice = useVoice()
  const micBlocked = !!voice.error && /^Microphone access is blocked/.test(voice.error)
  // The microphone can't be used here (not allowed on this tablet, or none): remembered for this
  // conversation, so Assisa stops trying to listen by herself and the screen says to type, never
  // "just talk". A tap on the customer's picture or the microphone tries once more.
  const [micDown, setMicDown] = useState(false)
  if (micBlocked && !micDown) setMicDown(true)
  // The kiosk's own demo plays itself: nobody is at the screen to tap a microphone, so it says nothing
  // about one. ("The microphone is off here. Please type your answer." is right at a kiosk, and noise in
  // a walkthrough that is answering by itself.)
  const selfPlaying = isSelfPlaying()
  const micDownRef = useRef(false)
  micDownRef.current = micDown || micBlocked
  /** The microphone is down only because on-device listening wasn't ready (Bank Privacy Mode). */
  const downOnDevice = useRef(false)
  const tryMicAgain = () => {
    micDownRef.current = false
    downOnDevice.current = false
    setMicDown(false)
  }
  const voiceSettings = useVoiceSettings()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [comparing, setComparing] = useState(false)
  const closeCompare = useCallback(() => setComparing(false), [])
  const [text, setText] = useState('')
  // Sound on/off is remembered on this laptop, like the other voice settings.
  const sound = canSpeak && voiceSettings.sound
  // If the voice can't speak, Assisa's messages simply appear as text. Why (provider, credit, a
  // limit) is not the customer's concern: staff see it in the staff panel (ServiceStatus).
  const list = useRef<HTMLOListElement>(null)

  // Assistant messages up to this id are shown. On reopening a draft, what came after the
  // customer's last words is revealed (and read out) again.
  const [shownUpTo, setShownUpTo] = useState(() => Math.max(seenUpTo, request.chat.filter((m) => m.from === 'customer').at(-1)?.id ?? 0))
  const [typing, setTyping] = useState(false)
  const shownRef = useRef(shownUpTo)
  /** The line being held on screen as the one she is saying now (the demo, with no voice). */
  const holding = useRef(0)
  const latest = useRef(request)
  latest.current = request
  const soundRef = useRef(sound)
  soundRef.current = sound
  const alive = useRef(true)
  const revealing = useRef(false)

  /**
   * Her turn: from the moment she has something still to say until her last line is on the screen.
   * While it lasts the typing box is hers — a key pressed mid-question cannot cut her off halfway
   * through it (the voice can still be talked over: see the cut-in in features/voice/focus/turn.ts,
   * which now needs a deliberate voice, not the room). The words wait in the box, ready to send,
   * rather than being thrown away.
   */
  const [herTurn, setHerTurn] = useState(false)
  const tellTurn = useRef(onHerTurn)
  tellTurn.current = onHerTurn
  const tellVoice = useRef(onCustomerVoice)
  tellVoice.current = onCustomerVoice
  useEffect(() => {
    tellVoice.current?.(voice.hearing)
  }, [voice.hearing])
  useEffect(() => () => tellVoice.current?.(false), [])
  useEffect(() => {
    tellTurn.current?.(herTurn)
  }, [herTurn])
  useEffect(() => () => tellTurn.current?.(false), [])
  const waiting = awaitingCustomer(request.phase) && !locked && !herTurn

  // "Read it to me" (Bank Privacy Mode): her recorded pieces are fetched ahead, for this visit's
  // language and her voice, from the app's own files (generic: a digit, a month, a letter), so a
  // reading later joins them on the tablet and sends nothing (features/voice/readAloud).
  const pieceVoice = voiceSettings.provider === 'openai' ? voiceSettings.openaiVoice : undefined
  const pieceLanguage = request.language === 'pcm' ? 'pcm' : 'en'
  useStoreValue(piecesReady)
  useEffect(() => {
    if (mustStayOnDevice() && pieceVoice && !selfPlaying) void loadPieces(pieceLanguage, pieceVoice)
  }, [pieceLanguage, pieceVoice, selfPlaying])
  const canReadAloud = mustStayOnDevice() && !!pieceVoice && readAloudReady(pieceLanguage, pieceVoice)
  const [readingAloud, setReadingAloud] = useState(false)
  const readingRef = useRef(false)
  /** When her last reading ended (or was cut off): a "stop" just after it is for the reading. */
  const readEndedAt = useRef(0)
  const choseVoice = request.notice?.choice === 'voice-or-text'
  /** Assisa listens by herself: while greeting (they can just answer out loud), and all through
   *  the conversation once they chose to speak. Not if they chose to type or have staff type. */
  const listensBy = (r: AssistedRequest) => r.phase === 'greet' || r.notice?.choice === 'voice-or-text'
  // The mic is offered while choosing, and afterwards only if the customer chose to speak.
  const lockedRef = useRef(locked)
  lockedRef.current = locked
  const micOffered = !locked && canListen && micAllowed(request.phase) && (request.phase === 'greet' || choseVoice)
  // Muted: Assisa keeps talking, but doesn't listen until the customer unmutes (they may be talking
  // to someone beside them).
  const [muted, setMuted] = useState(false)
  const mutedRef = useRef(muted)
  mutedRef.current = muted
  // Resting: nobody spoke for a while, so listening paused by itself (rest.ts). A tap wakes it.
  const [resting, setResting] = useState(false)
  const restingRef = useRef(false)
  /** When either side last said something (Assisa's latest line, or the customer's words). */
  const lastActivity = useRef(0)
  const touchListening = () => {
    lastActivity.current = Date.now()
  }
  // "This one": whatever Assisa tells the customer to use lights up while she says it, with a tag
  // naming it (features/assistant/pointAt.ts): the microphone, the typing box, Send, their picture.
  // It stays lit until they use it, or a little while after her turn.
  const [pointed, setPointed] = useState<PointAt[]>([])
  const pointMic = pointed.includes('mic')
  const unpoint = (...what: PointAt[]) => setPointed((now) => (now.some((p) => what.includes(p)) ? now.filter((p) => !what.includes(p)) : now))
  // Assisa remembers this customer's voice for this conversation only, and forgets it after.
  useEffect(() => {
    focusOn(request.id)
    return () => forgetVoices()
  }, [request.id])

  // Stop listening as soon as the identity check starts.
  const stopEars = voice.stop
  useEffect(() => {
    if (request.phase === 'identity' || locked) stopEars()
  }, [request.phase, stopEars, locked])
  // Another language chosen while she is talking (the kiosk's menu): she stops the line she was
  // saying in the first one, and goes on to what she says next, in the one they chose.
  const spokenIn = useRef(request.language ?? 'en')
  const hushNow = voice.hush
  useEffect(() => {
    const now = request.language ?? 'en'
    if (spokenIn.current === now) return
    spokenIn.current = now
    hushNow()
  }, [request.language, hushNow])
  // On the form's screen the talk is a strip: it shows the last thing said — her question, or the
  // answer just given — and opens out to the whole conversation on a tap.
  const [sayingOpen, setSayingOpen] = useState(false)
  const lastAssistantId = request.chat.filter((m) => m.from === 'assistant').at(-1)?.id ?? 0
  const allShown = shownUpTo >= lastAssistantId
  // A guest ("Try the demo") has no staff member beside them and no paper form: speak or type.
  // Never "All correct" (or its pair) before the read-back card they confirm is in the conversation.
  const cardMissing = (request.phase === 'readback' || request.phase === 'correct') && !request.chat.some((m) => m.readback)
  const replies = allShown && !cardMissing ? quickReplies(request).filter((r) => !isGuest() || !/staff|paper/i.test(r)) : []
  /*
   * The answers to tap light up as they appear under her question (one after another, a "tap one of
   * these"), and settle after a few seconds or once one is tapped. Every time new answers appear,
   * whatever she said: they are what the customer can do next.
   */
  const repliesKey = waiting && replies.length ? `${lastAssistantId}:${replies.join('|')}` : ''
  const [repliesSeen, setRepliesSeen] = useState('')
  useEffect(() => {
    if (!repliesKey) return
    const t = window.setTimeout(() => setRepliesSeen(repliesKey), REPLIES_LIT_MS)
    return () => window.clearTimeout(t)
  }, [repliesKey])
  const repliesLit = !!repliesKey && (repliesSeen !== repliesKey || pointed.includes('replies'))
  // The typing box and Send are lit only once they can be used (it is the customer's turn).
  const pointInput = waiting && pointed.includes('input')
  const pointSend = waiting && pointed.includes('send')
  // What she pointed at settles a while after her turn, if it wasn't used.
  useEffect(() => {
    if (herTurn || !pointed.length) return
    const t = window.setTimeout(() => setPointed([]), POINT_MS)
    return () => window.clearTimeout(t)
  }, [herTurn, pointed])
  const typingLabel = request.notice?.choice === 'staff-assisted' ? 'Staff typing for the customer' : linesFor(request.language).typeYourAnswer

  // Listening missed the name twice: it goes in the typing box, ready to correct, once she has asked.
  const inputRef = useRef<HTMLInputElement>(null)
  const prefill = allShown && waiting ? request.asking?.prefill : undefined
  const [prefilled, setPrefilled] = useState<string | undefined>()
  if (prefill && prefill !== prefilled) {
    setPrefilled(prefill)
    setText(prefill)
  }
  useEffect(() => {
    const box = inputRef.current
    if (!prefill || !box) return
    box.focus()
    box.setSelectionRange(box.value.length, box.value.length)
  }, [prefill])

  // Her question, when the customer cut in before she asked it: shown without being spoken (they
  // have answered it). Every other line is still said (features/voice/cutIn.ts).
  const answered = useRef(new Set<number>())
  /** The line she is saying now, and the one to say again (it was talked over). */
  const sayingId = useRef(0)
  const sayAgain = useRef(0)
  /** The customer cut in (spoke, typed or tapped): stop talking, like a person would. Only her
   *  question is left unsaid; what else she had to tell them is said once they have spoken. */
  const cutIn = () => {
    const hers = latest.current.chat.filter((m) => m.from === 'assistant').map((m) => m.id)
    const { answered: question, again } = cutInOn(hers, shownRef.current, sayingId.current)
    if (question) answered.current.add(question)
    if (again) sayAgain.current = again
    voice.hush()
    paused.current?.settle('drop')
  }
  /** The customer has the floor (they tapped to speak): she says nothing more until they have
   *  spoken, or a little while has passed with nothing heard. */
  const floor = useRef<{ wait: Promise<void>; give: () => void } | null>(null)
  const giveFloor = () => {
    const f = floor.current
    floor.current = null
    f?.give()
  }
  /** Resolves when she may speak again (at once when nobody has the floor). */
  const floorWait = () => floor.current?.wait ?? Promise.resolve()
  const takeFloor = () => {
    if (floor.current) return
    let give: () => void = () => {}
    const wait = new Promise<void>((resolve) => (give = resolve))
    const timer = window.setTimeout(giveFloor, 12000)
    floor.current = {
      wait,
      give: () => {
        window.clearTimeout(timer)
        give()
      },
    }
  }
  /** A voice started while Assisa talked. Until it is known whether that was the customer (words
   *  came through) or just a noise, she holds her breath exactly where she is. After a noise she
   *  carries on from the same word: the line is never started again, and nothing of it is lost. */
  const paused = useRef<{ settle: (v: 'drop' | 'resume') => void; verdict: Promise<'drop' | 'resume'> } | null>(null)
  /** The guard on the line being said (so it can't hold the conversation for ever): it stops while
   *  she holds her breath. */
  const lineGuard = useRef<{ hold: () => void; go: () => void } | null>(null)
  const listenAlongNow = useRef<(() => void) | null>(null)
  const pauseForVoice = () => {
    if (paused.current) return
    let settle: (v: 'drop' | 'resume') => void = () => {}
    const verdict = new Promise<'drop' | 'resume'>((resolve) => (settle = resolve))
    // Listening failed without a word either way: carry on after a moment.
    const timer = window.setTimeout(() => settle('resume'), 6000)
    const mine = {
      settle: (v: 'drop' | 'resume') => {
        window.clearTimeout(timer)
        settle(v)
      },
      verdict,
    }
    paused.current = mine
    lineGuard.current?.hold()
    voice.pause()
    void verdict.then((v) => {
      if (paused.current === mine) paused.current = null
      // The customer: cutIn has stopped her. Only a noise: on she goes, and listens along again.
      if (v !== 'resume' || !alive.current) return
      lineGuard.current?.go()
      voice.resume()
      listenAlongNow.current?.()
    })
  }

  /** Listening paused by itself; it starts again from now. */
  const wake = () => {
    restingRef.current = false
    setResting(false)
    touchListening()
  }
  /** Nobody spoke for a while: stop listening, and say so once. */
  const rest = () => {
    if (restingRef.current) return
    restingRef.current = true
    setResting(true)
    voice.stop()
    say(latest.current.id, linesFor(latest.current.language).listeningRested)
  }

  /** The customer spoke and it didn't get through (features/voice/missed.ts): their words were
   *  lost on the way, no words came of the voice, or a voice was left out as someone else's. She
   *  listens again, and says so aloud when it matters, so nobody is left talking to a microphone
   *  that has quietly closed, with a notice they can't read. */
  const misses = useRef(noMisses())
  const missed = (kind: Miss) => {
    // (A voice that was left out: the microphone is still open, and the floor still theirs.)
    if (kind !== 'left-out') giveFloor()
    const r = latest.current
    if (!alive.current || lockedRef.current || mutedRef.current || restingRef.current || r.pending || !micAllowed(r.phase)) return
    const { next, action } = onMiss(misses.current, kind)
    misses.current = next
    // Where listening has to stay on the device (Bank Privacy Mode) and the device can't listen just
    // now (its model is still getting ready, isn't there, is too slow, or doesn't know the
    // language): the microphone counts as down, so the screen says to type and never "just talk",
    // and she stops opening it by herself. It comes back by itself when the model is ready (below),
    // or with a tap on the microphone.
    if (kind === 'cannot' && mustStayOnDevice()) {
      micDownRef.current = true
      downOnDevice.current = true
      setMicDown(true)
    }
    if (action === 'nothing') return
    if (action === 'listen') {
      if (!revealing.current && !voice.earsOpen()) listenNow()
      return
    }
    // Said as one of her lines: spoken aloud, and she listens again when she has said it.
    const said = linesFor(r.language)
    const guest = isGuest() || r.channel === 'kiosk'
    touchListening()
    voice.stop()
    say(r.id, action === 'say' ? said.unclear : action === 'offer' ? said.unclearOffer({ guest }) : said.cantHear({ guest }))
  }

  const send = (value: string) => {
    const clean = value.trim()
    if (!clean || !waiting) return
    // "Read it to me", typed: she reads, and nothing is sent to be understood.
    if (askedToHear(clean)) {
      setText('')
      return void readItToMe()
    }
    // They answered: nothing needs pointing at any more.
    setPointed([])
    setRepliesSeen(repliesKey)
    if (restingRef.current) wake()
    misses.current = heardAgain(misses.current, false)
    touchListening()
    cutIn()
    voice.stop()
    converse(request.id, clean)
    setText('')
  }

  // A line sent for the customer from outside the chat (the demo's tap-to-try), like typing it.
  // Tapped while Assisa is still talking: it waits for the customer's turn and goes then (it used to
  // be dropped, and the conversation sat waiting for an answer the customer thought they had given).
  // Only for the question it was tapped for: an answer tapped earlier is never sent again when
  // this conversation comes back on the screen (features/guest/outbox.ts).
  const sentOutbox = useRef(0)
  useEffect(() => {
    if (!outbox || !outboxDue(outbox, sentOutbox.current, latest.current.chat.at(-1)?.id ?? 0, waiting)) return
    sentOutbox.current = outbox.id
    send(outbox.text)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outbox?.id, waiting])

  // Listening knows what is coming (an email, a phone number…) so it waits for spelled details.
  const heard: OnHeard = (said, how) => {
    // They have spoken (or it was only a noise): the floor is hers again.
    giveFloor()
    // Assisa's own voice from the speaker, not the customer's (it was doubted, and it is her last
    // line): carry on as if nothing was heard, and listen again for the customer.
    // Her last few lines as she said them aloud (the message and any choices read after it): an echo
    // can come from any of them, not only the last ("Sorry, would you like to…" heard while she
    // asked the name).
    const recent = latest.current.chat.filter((m) => m.from === 'assistant').slice(-5).map(spokenText)
    const doubted = !!how && (how.focus === 'unsure' || how.overlap)
    const echoed = recent.some((line, i) => (doubted && isEcho(said, line)) || (i < recent.length - 1 && wordForWord(said, line)))
    // A word or two from a doubtful voice that answers nothing ("Thank you." heard in a quiet room):
    // the same, rather than "Sorry, I didn’t catch that" before the customer has spoken. Once: if
    // it happens again straight away, it is the customer trying to answer, and she says she didn't
    // catch it (they used to be left repeating themselves to no reply).
    let quietly = echoed
    if (!echoed && heardNothing(latest.current, said, { spoken: true, heard: how })) {
      const { next, action } = onMiss(misses.current, 'no-words')
      quietly = action === 'listen'
      if (quietly) misses.current = next
    }
    if (quietly) {
      paused.current?.settle('resume')
      if (!revealing.current && !voice.earsOpen()) listenNow()
      return
    }
    // "Read it to me", or "stop" while (or just after) she read: hers to do on the tablet, never an
    // answer to the form, and nothing is sent to be understood.
    if (readingRef.current || Date.now() - readEndedAt.current < 4000) {
      if (asksToStop(said)) {
        voice.hush()
        if (!revealing.current && !voice.earsOpen()) listenNow()
        return
      }
    }
    if (askedToHear(said)) return void readItToMe()
    // Words came through: it was the customer cutting in. The rest of what she was saying is shown as text.
    misses.current = heardAgain(misses.current)
    touchListening()
    if (paused.current) cutIn()
    converse(latest.current.id, said, true, how)
  }
  /** `sure`: the customer tapped to speak, so the voice at the screen is theirs. */
  const listenNow = (sure = false) => {
    // Never on the self-playing demo: no microphone is opened anywhere in this walkthrough.
    if (selfPlaying) return
    if (mutedRef.current || restingRef.current || micDownRef.current) return
    // Nobody has spoken for a while: rest instead of listening on (rest.ts).
    if (restDue(lastActivity.current)) return rest()
    const chatThen = latest.current.chat.length
    const onQuiet = () => {
      giveFloor()
      // Nobody spoke before listening gave up: listen on, until it is time to rest. Not if anything
      // happened meanwhile (they typed or tapped, Assisa spoke, or listening was stopped on purpose).
      const r = latest.current
      if (!alive.current || lockedRef.current || mutedRef.current || restingRef.current || revealing.current || r.pending || r.chat.length !== chatThen || !micAllowed(r.phase) || voice.earsOpen()) return
      listenNow()
    }
    voice.listen(heard, { ...listeningHint(latest.current), language: latest.current.language }, onQuiet, { onMissed: missed, sure })
  }
  // On-device listening has just become ready, and the microphone was down only for want of it:
  // she listens again, without a word and without a tap.
  const deviceListening = useStoreValue(whisperStatus).state
  useEffect(() => {
    if (deviceListening !== 'ready' || !downOnDevice.current) return
    downOnDevice.current = false
    micDownRef.current = false
    setMicDown(false)
    const r = latest.current
    if (alive.current && !lockedRef.current && !revealing.current && !r.pending && listensBy(r) && micAllowed(r.phase) && !voice.earsOpen()) listenNow()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceListening])
  /** What Assisa says for a message: the message, then any choices to tap, said aloud. */
  const spokenText = (m: { id: number; text: string }) => `${m.text} ${choicesSaid(latest.current, m.id)}`.trim()
  const namesOf = (r: AssistedRequest) => (r.values.customerName?.value ? [r.values.customerName.value] : [])

  /** The customer asked to hear their details (said or typed), and there are details to read. */
  const askedToHear = (said: string) => mustStayOnDevice() && asksToHear(said) && cardDetails(latest.current, formOf(latest.current)).length > 0
  /**
   * Read the customer's details to them, in her voice, from her pieces joined on the tablet: the
   * whole card on the read-back, otherwise the details she has just noted. A second tap stops it,
   * and so does the customer speaking (the microphone listens along, as it does while she talks).
   * Where the reading can't be made whole, she says her line asking a member of staff instead.
   */
  const readItToMe = async () => {
    if (readingRef.current) return voice.hush()
    const r = latest.current
    const form = formOf(r)
    const atReadback = r.phase === 'readback' || r.phase === 'correct'
    const details = atReadback ? cardDetails(r, form) : latestDetails(r, form)
    if (!details.length) return
    unpoint('you')
    readingRef.current = true
    setReadingAloud(true)
    // The microphone she had open for an answer closes, and opens again to listen along: speaking stops her.
    voice.stop()
    const along = () => {
      if (!readingRef.current || selfPlaying || mutedRef.current || micDownRef.current || voice.earsOpen()) return
      voice.listenAlong(heard, { ...listeningHint(latest.current), language: latest.current.language }, {
        talking: () => readingRef.current,
        onCutIn: () => {
          if (readingRef.current) voice.hush()
        },
        onNothing: along,
        onMissed: () => {},
      })
    }
    along()
    const L = linesFor(r.language)
    try {
      await readOut(
        details,
        { language: r.language === 'pcm' ? 'pcm' : 'en', voice: pieceVoice, ask: atReadback },
        {
          play: (sound) => voice.readAloud(sound),
          sayStaffLine: () => new Promise<void>((done) => void voice.speak([L.staffReadsDetails], done, undefined, { language: r.language, forms: [form] })),
        },
      )
    } finally {
      readingRef.current = false
      readEndedAt.current = Date.now()
      if (alive.current) setReadingAloud(false)
    }
    // Then she listens for their answer again (the listening along may still be open: it is the same).
    const now = latest.current
    if (alive.current && !lockedRef.current && !revealing.current && !now.pending && listensBy(now) && canListen && micAllowed(now.phase) && !voice.earsOpen()) listenNow()
  }

  const reveal = (id: number) => {
    // While the demo is holding her last line on screen (the seconds she would be saying it), the
    // bubble is not drawn: it would show her finished before she has finished.
    if (holding.current === id) return
    if (id <= shownRef.current) return
    shownRef.current = id
    setShownUpTo(id)
    setTyping(false)
  }

  // Reveal queued assistant messages one by one. The loop reads the latest request each time
  // round, so messages that arrive while it runs are picked up without restarting it.
  const lastId = request.chat.at(-1)?.id ?? 0
  useEffect(() => {
    alive.current = true
    const run = async () => {
      if (revealing.current) return
      revealing.current = true
      let revealedAny = false
      // She has something to say: her turn, and the typing box waits for it.
      setHerTurn(true)
      // With OpenAI or private listening, the customer can cut in while Assisa is talking.
      const listenAlong = () => {
        const r = latest.current
        // The kiosk's demo plays itself: it must never open a microphone. A browser asks the visitor for
        // permission the moment one opens, and nothing in this walkthrough is going to be heard.
        if (selfPlaying) return
        if (lockedRef.current || mutedRef.current || restingRef.current || !soundRef.current || !listensBy(r) || !micAllowed(r.phase) || voice.earsOpen()) return
        voice.listenAlong(heard, { ...listeningHint(r), language: r.language }, {
          talking: () => revealing.current,
          onCutIn: () => {
            if (revealing.current) pauseForVoice()
          },
          // It heard only noise: carry on talking if she was, and quietly listen again for their
          // answer, without an error.
          onNothing: () => {
            paused.current?.settle('resume')
            const now = latest.current
            if (alive.current && !lockedRef.current && !revealing.current && !now.pending && micAllowed(now.phase) && !voice.earsOpen()) listenNow()
          },
          // A voice that didn't get through. While she is talking she carries on (her question is
          // still to come); once it is the customer's turn, it counts as a missed answer.
          onMissed: (kind) => {
            paused.current?.settle('resume')
            if (!revealing.current) missed(kind)
          },
        })
      }
      listenAlongNow.current = listenAlong
      try {
        while (alive.current) {
          const next = latest.current.chat.find((m) => m.from === 'assistant' && m.id > shownRef.current)
          if (!next) break
          // The customer has the floor (they tapped to speak): she waits until they have spoken.
          if (floor.current) {
            setTyping(false)
            await floor.current.wait
            if (!alive.current) break
            continue
          }
          // Playing herself on the website there is no voice, but she is still *talking*: the seconds the
          // words are arriving are her turn, and her picture should say so (the sound wave under it).
          const noVoice = selfPlaying && !soundRef.current
          revealedAny = true
          const said = linesFor(latest.current.language)
          // A new line from Assisa starts the wait for an answer again (not her own "resting" line).
          if (next.text !== said.listeningRested) touchListening()
          // "This one": what she tells them to use lights up while she says it.
          const pointing = pointAt(next.text, said)
          if (pointing.length) setPointed(pointing)
          listenAlong()
          const silent = !soundRef.current || answered.current.has(next.id)
          // Premium voice: start preparing this and the next couple of messages now, in parallel.
          if (soundRef.current) {
            latest.current.chat
              .filter((m) => m.from === 'assistant' && m.id > shownRef.current)
              .slice(0, 3)
              .forEach((m) => voice.prepare(spokenText(m), { keep: keepable(spokenText(m), latest.current), names: namesOf(latest.current), language: latest.current.language, forms: [formOf(latest.current)] }))
          }
          setTyping(true)
          const instant = reduceMotion()
          // A short "thinking" pause; a little longer for longer messages when there is no voice to pace them.
          // The website's demo has no voice to pace it, and its walkthrough already holds each line
          // long enough to read: a shorter pause here keeps the whole run to a few minutes rather
          // than the better part of one line at a time.
          const pacing = soundRef.current ? 350 : noVoice ? Math.min(1100, 300 + next.text.length * 12) : Math.min(2200, 700 + next.text.length * 22)
          await sleep(instant || (!noVoice && answered.current.has(next.id)) ? 0 : pacing)
          if (!alive.current) break
          // Nothing more is said before this one: it is the last line of her turn, so it is the one that
          // holds the talking wave, for about as long as it would take her to say it.
          const lastOfTurn = !latest.current.chat.some((m) => m.from === 'assistant' && m.id > next.id)
          if (noVoice && lastOfTurn) {
            holding.current = next.id
            // On the website the walkthrough plays itself and a visitor is watching a demo, not
            // listening to a person: each line still holds the screen long enough to read, but the
            // run as a whole stays a few minutes rather than one long line after another.
            const hold = selfPlaying ? Math.min(2200, 600 + next.text.length * 14) : Math.min(6000, 1100 + next.text.length * 38)
            await sleep(instant ? 0 : hold)
            holding.current = 0
            reveal(next.id)
            if (!alive.current) break
          }
          if (!silent && !answered.current.has(next.id)) {
            // The bubble appears when speech starts (or after a few seconds, if the voice is slow to
            // arrive: it is still spoken when it does). The loop moves on when speech ends.
            const say = () =>
              new Promise<void>((done) => {
                const show = window.setTimeout(() => reveal(next.id), 6000)
                // Only a guard for a browser whose audio never starts or ends, so the conversation
                // can't get stuck. Generous before she starts (a slow voice is waited for, asked for
                // again, then given to the browser's voice); from when she starts, the time the line
                // takes and more. It stops while she holds her breath.
                let guardMs = 75000
                let cap = window.setTimeout(done, guardMs)
                lineGuard.current = {
                  hold: () => window.clearTimeout(cap),
                  go: () => {
                    window.clearTimeout(cap)
                    cap = window.setTimeout(done, guardMs)
                  },
                }
                const finish = () => {
                  window.clearTimeout(show)
                  window.clearTimeout(cap)
                  reveal(next.id)
                  done()
                }
                // The message, then any choices to tap, said aloud.
                const words = spokenText(next)
                voice.speak(
                  [words],
                  finish,
                  () => {
                    window.clearTimeout(show)
                    reveal(next.id)
                    guardMs = 10000 + words.length * 120
                    lineGuard.current?.go()
                  },
                  { keep: keepable(words, latest.current), names: namesOf(latest.current), language: latest.current.language, forms: [formOf(latest.current)] },
                )
              })
            sayingId.current = next.id
            await say()
            // They cut in on a line that wasn't her question: she says it again, whole, once they
            // have spoken, so nothing she had to tell them is lost.
            while (sayAgain.current === next.id && alive.current && !lockedRef.current) {
              sayAgain.current = 0
              await floorWait()
              if (!alive.current) break
              listenAlong()
              await say()
            }
            sayingId.current = 0
            lineGuard.current = null
            // A pause still open here is a stale one: on she goes.
            paused.current?.settle('resume')
          } else {
            reveal(next.id)
          }
          // The microphone settles a few seconds after she has explained it (the rest waits to be used).
          if (pointing.includes('mic')) window.setTimeout(() => unpoint('mic'), silent ? 6000 : 3000)
          if (!alive.current) break
          if (!instant && !answered.current.has(next.id)) await sleep(soundRef.current ? 150 : 380)
        }
        // Then listen for their answer: from the greeting on (no tap needed), and all through once
        // they chose to speak.
        const r = latest.current
        if (alive.current && !selfPlaying && !lockedRef.current && revealedAny && listensBy(r) && canListen && micAllowed(r.phase) && !voice.earsOpen()) listenNow()
      } finally {
        revealing.current = false
        if (alive.current) {
          setTyping(false)
          // Her turn is over: the box is the customer's again, and her question can be answered.
          setHerTurn(false)
        }
        // Her turn is over: the demo's script may answer now (see waitForAssisa).
        if (alive.current) assisaDone()
      }
    }
    void run()
    return () => {
      alive.current = false
    }
    // Kick the loop when a message arrives or sound is toggled; it reads everything else live.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId, sound])

  // Keep the newest message fully in view, clear of the input box: scroll the conversation to its
  // very bottom (its padding included, so the last picture and sound wave show too).
  const atBottom = useRef(true)
  const toBottom = useCallback((smooth: boolean) => {
    const el = list.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth && !reduceMotion() ? 'smooth' : 'auto' })
  }, [])
  useEffect(() => {
    toBottom(true)
    atBottom.current = true
  }, [shownUpTo, typing, lastId, voice.interim, voice.speaking, voice.hearing, toBottom])
  // When the space for the conversation changes (quick answers or the answer to tap appear under
  // it, or the window is resized), or something in it grows (her case card, step by step), stay at
  // the bottom, unless the customer scrolled up to read. Only their own scrolling (a wheel, a
  // finger, the scroll bar, a key) lets go of the bottom: the conversation's own smooth scroll passes
  // through "not at the bottom" on its way down, and must not count, or a message that arrives with
  // its quick answers is left half hidden under them.
  useEffect(() => {
    const el = list.current
    if (!el || typeof ResizeObserver === 'undefined') return
    let theirsAt = 0
    const theirs = () => {
      theirsAt = performance.now()
    }
    const onScroll = () => {
      if (el.scrollHeight - el.scrollTop - el.clientHeight < 60) atBottom.current = true
      else if (performance.now() - theirsAt < 1200) atBottom.current = false
    }
    const resized = new ResizeObserver(() => {
      if (atBottom.current) toBottom(false)
    })
    resized.observe(el)
    const grown = typeof MutationObserver === 'undefined' ? undefined : new MutationObserver(() => {
      if (atBottom.current) toBottom(true)
    })
    grown?.observe(el, { childList: true, subtree: true, characterData: true })
    const own = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const
    own.forEach((name) => el.addEventListener(name, theirs, { passive: true }))
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      resized.disconnect()
      grown?.disconnect()
      own.forEach((name) => el.removeEventListener(name, theirs))
      el.removeEventListener('scroll', onScroll)
    }
  }, [toBottom])

  // The live shape: from the very first message (tap it to answer by voice), and all through the
  // conversation once the customer chose to speak.
  const live = canListen && !locked && (request.phase === 'greet' || choseVoice) && request.phase !== 'confirmed' && request.phase !== 'closed'
  const T = linesFor(request.language)
  const canTalk = waiting && micAllowed(request.phase) && !request.pending
  const turnNow = { speaking: voice.speaking, muted, micDown, resting, listening: voice.listening, hearing: voice.hearing, thinking: typing || !!request.pending, canTalk }
  // Where nothing can be tapped, the line says what she is doing and never asks for a microphone.
  const turnLabel = selfPlaying && turnOf(turnNow) === 'waiting' ? (typing || request.pending ? T.liveThinking : '') : turnWords(turnNow, T)
  const orb: LiveState = turnOf(turnNow)
  const orbLabel = turnLabel || turnWords(turnNow, T)
  // The demo has no microphone, so its turn line is a picture of the conversation, not a control.
  const orbControls = !selfPlaying
  /** Tap the circle: unmute if muted; otherwise stop Assisa talking and listen now (with the
   *  microphone down, that is one more try). */
  const tapOrb = () => {
    unpoint('you')
    if (muted) return toggleMute()
    if (restingRef.current) wake()
    // Never during the bank's identity check, or while there's nothing to answer.
    if (!canTalk || (voice.listening && !voice.speaking)) return
    tryMicAgain()
    cutIn()
    // They asked to speak: she says nothing more until they have.
    takeFloor()
    listenNow(true)
  }
  function toggleMute() {
    unpoint('mic')
    // The microphone couldn't be used: a tap on it is one more try, not a mute.
    if (micDownRef.current && !mutedRef.current) {
      tryMicAgain()
      if (!revealing.current && canTalk && !voice.earsOpen()) listenNow(true)
      return
    }
    // Listening is resting (not muted): a tap on the microphone wakes it, it doesn't mute.
    if (restingRef.current && !mutedRef.current) {
      wake()
      if (!revealing.current && canTalk && !voice.earsOpen()) listenNow(true)
      return
    }
    const next = !mutedRef.current
    mutedRef.current = next
    setMuted(next)
    if (next) return voice.stop()
    if (restingRef.current) wake()
    // Unmuted while her question waits for an answer: listen again.
    if (!revealing.current && canTalk && !voice.earsOpen()) listenNow()
  }

  const lastReadback = [...request.chat].reverse().find((m) => m.readback)?.id
  const visible = request.chat.filter((m) => m.from === 'customer' || m.id <= shownUpTo)

  // Everything in the conversation, in order, so each run of messages ends with who said it.
  const card = readbackCard(request.values, formOf(request), T)
  const corrected = card.filter((row) => row.corrected)
  // At the kiosk (a public screen) the customer can ask to see their masked details for a short
  // time: "Show my details" on the card shows them here and on the form beside it
  // (features/kiosk/reveal.ts). They hide again when the customer has confirmed, and when this
  // conversation leaves the screen (they walked away, started over, or it was wiped).
  const revealed = useRevealed(request.id)
  const canReveal = isKiosk() && card.some((row) => row.full !== row.display)
  const settled = request.phase === 'confirmed' || request.phase === 'closed'
  useEffect(() => {
    if (settled) hideDetails()
  }, [settled])
  useEffect(() => hideDetails, [request.id])
  const privates = isKiosk() ? privateDetails(request, formOf(request)) : []
  /** The customer's own words: at the kiosk, a private detail they typed is masked like the card's,
   *  and shown again with it. Where a PIN or another secret was taken out, plain and kind words say
   *  so in their language ("[removed for your safety]"), not the record's own marker. */
  const ownWords = (words: string) => removedKindly(privates.length ? saidOnScreen(words, privates, revealed) : words, T)
  const lines: Line[] = visible.map((m) =>
    m.readback && m.id === lastReadback
      ? {
          key: String(m.id),
          from: 'assistant',
          className: 'msg-card',
          body: (
            <>
              <p className="card-title">{isComplaint(formOf(request)) ? T.cardCheckComplaint : T.cardCheckDetails}</p>
              {(['customer', 'complaint'] as const).map((part) => {
                const rows = card.filter((row) => row.part === part)
                if (rows.length === 0) return null
                return (
                  <section key={part} className="card-part">
                    <h4 className="card-part-title">{part === 'customer' ? T.cardYourDetails : T.cardWhatHappened}</h4>
                    <dl>
                      {rows.map((row) => (
                        // Private details are masked (shown in full while the customer asked to see
                        // them); a corrected critical detail is marked to check.
                        <div key={row.key} className={row.corrected ? 'is-corrected' : undefined}>
                          <dt>{row.label}{row.corrected && <span className="corrected-tag"> · {T.cardCorrectedTag}</span>}</dt>
                          <dd className={revealed && row.full !== row.display ? 'is-shown' : undefined}>{revealed ? row.full : row.display}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                )
              })}
              {canReadAloud && <ReadItToMe reading={readingAloud} onToggle={() => void readItToMe()} lang={request.language} />}
              {canReveal && <ShowDetails id={request.id} lang={request.language} />}
              {corrected.length > 0 && (
                <p className="card-corrected">
                  {T.cardYouCorrected({ labels: corrected.map((row) => row.label.toLowerCase()).join(` ${T.cardAnd} `) })}
                </p>
              )}
              <p>{request.phase === 'correct' ? T.cardAnythingElse : T.cardIsCorrect}</p>
            </>
          ),
        }
      : m.caseCard && request.caseFile
        ? {
            // Assisa looks into the complaint: her line, then the case card, live, under it.
            key: String(m.id),
            from: 'assistant',
            className: 'msg-card msg-case',
            body: (
              <>
                <p className="case-lead">{m.text}</p>
                <CaseCard request={request} />
              </>
            ),
          }
        : { key: String(m.id), from: m.from, body: m.from === 'customer' ? ownWords(m.text) : m.text },
  )
  /** The last thing said, as the form's strip shows it: her last line, or the customer's last answer. */
  const lastSaid = visible.at(-1)
    ? (() => {
        const m = visible.at(-1)!
        return { from: m.from, text: request.chat.find((c) => c.id === m.id)?.text ?? '' }
      })()
    : undefined
  if (request.pending) lines.push({ key: 'pending', from: 'customer', body: ownWords(request.pending) })
  if (typing || request.pending) lines.push({ key: 'typing', from: 'assistant', className: 'msg-typing', label: 'Assisa is typing', body: <><i /><i /><i /></> })
  if (voice.listening && !micDown && (voice.interim || (!typing && !voice.speaking))) lines.push({ key: 'live', from: 'customer', className: voice.interim === UNDERSTANDING ? 'msg-live is-reading' : 'msg-live', body: voice.interim === UNDERSTANDING ? T.bubbleUnderstanding : voice.interim && voice.interim !== 'Listening…' ? voice.interim : T.bubbleListening })
  // Whose picture shows the sound wave: Assisa's latest message while she speaks, or the
  // customer's latest line while they speak. Nobody talking, no wave.
  const lastFrom = (from: Who) => lines.findLastIndex((l) => l.from === from && l.key !== 'typing')
  // With no voice (the demo playing itself), her newest line is still her turn: it holds the wave.
  const talkingAt = voice.speaking || selfPlaying ? lastFrom('assistant') : voice.hearing ? lastFrom('customer') : -1

  return (
    <section className="chat" aria-label="Conversation with the customer">
      <header className="chat-head">
        <div className="chat-who">
          <span className="chat-avatar" aria-hidden="true">A</span>
          <div>
            <b>Assisa assistant</b>
            <span>{voice.speaking ? 'Speaking…' : typing || request.pending ? 'Typing…' : voice.listening && !micDown ? 'Listening…' : request.caseFile?.state === 'checking' ? T.caseTitle : isComplaint(formOf(request)) ? 'Here to help with your complaint' : 'Here to help you fill in your form'}</span>
          </div>
        </div>
        {/* At the kiosk the sound button is in the kiosk's own top bar (one, not two). */}
        {canSpeak && !isKiosk() && (
          <div className="chat-tools">
            {/* Voice settings (providers, voices) are a staff tool: not offered to demo visitors. */}
            {!isGuest() && !isKiosk() && (
              <button type="button" className="chat-sound" aria-expanded={settingsOpen} onClick={() => setSettingsOpen((o) => !o)}>
                Voice settings
              </button>
            )}
            <button
              type="button"
              className="chat-sound"
              aria-pressed={sound}
              onClick={() => {
                if (sound) voice.hush()
                setVoiceSettings({ sound: !sound })
              }}
            >
              {sound ? 'Sound on' : 'Sound off'}
            </button>
          </div>
        )}
      </header>

      {settingsOpen && (
        <VoiceSettings
          onPreview={(sample) => voice.speak([sample])}
          onClose={() => setSettingsOpen(false)}
          onCompare={isGuest() || isKiosk() ? undefined : () => { voice.hush(); setSettingsOpen(false); setComparing(true) }}
        />
      )}
      {comparing && <VoiceAudition onClose={closeCompare} />}

      {layout === 'paper' ? (
        /* The form has the screen: the talk is a strip. The last thing said (her question, or the
           answer just given) is all that is shown, opened out to the whole conversation by the
           button beside it. */
        <div className={`paper-said${sayingOpen ? ' is-open' : ''}`}>
          <button type="button" className="paper-said-line" aria-expanded={sayingOpen} onClick={() => setSayingOpen((o) => !o)}>
            <span className="paper-said-mark" aria-hidden="true">{lastSaid?.from === 'customer' ? 'You' : 'Assisa'}</span>
            <span className="paper-said-text">{lastSaid?.text || turnLabel || T.liveThinking}</span>
            <span className="paper-said-more">{sayingOpen ? 'Hide' : `${lines.length} said`}</span>
          </button>
          {sayingOpen && (
            <ol className="paper-said-all" aria-label="What has been said">
              {(lead ? [{ key: 'lead', from: 'assistant' as Who, body: lead as ReactNode }] : [])
                .concat(lines.map((line) => ({ key: String(line.key), from: line.from as Who, body: line.body as ReactNode })))
                .map((line) => (
                <li key={line.key} className={`msg msg-${line.from}`}>
                  {line.body}
                </li>
              ))}
            </ol>
          )}
        </div>
      ) : (
      <div className="scroll-wrap chat-scroll">
      <ol className="chat-list" ref={list} aria-live="polite">
        {lead && <li className="chat-lead">{lead}</li>}
        {lines.map((line, i) => {
          // The last message in a run from the same speaker carries their picture.
          const last = lines[i + 1]?.from !== line.from
          return (
            <li key={line.key} className={`msg msg-${line.from}${line.className ? ` ${line.className}` : ''}${last ? ' is-last' : ''}`} aria-label={line.label}>
              {!line.label && <span className="sr-only">{line.from === 'assistant' ? 'Assisa: ' : 'You: '}</span>}
              {line.body}
              {last && <Speaker from={line.from} talking={i === talkingAt} />}
            </li>
          )
        })}
      </ol>
      <ScrollRail target={list} />
      </div>
      )}
      {/* The live stage, its own space just under the conversation and in the same colour, so it
          looks part of it but never covers a message: whose turn it is (Assisa, the line, you),
          and in words just under it. */}
      {live && (
        <div className={`live-stage is-${orb}`}>
          <TurnLine state={orb} label={orbLabel} onTap={tapOrb} disabled={!orbControls || (!muted && !canTalk)} point={pointed.includes('you') && orbControls ? T.pointTapHere : undefined} />
          <p className="live-status" aria-live="polite">{turnLabel}</p>
        </div>
      )}

      {footer ? <footer className="chat-foot is-custom">{footer}</footer> : (
      <footer className="chat-foot">
        {/* A blocked microphone is the small mark beside the box (below), not a red line. */}
        {voice.error && !micBlocked && <p className="chat-error" role="alert">{troubleSaid(voice.error, T)}</p>}
        {help}
        {waiting && replies.length > 0 && (
          <div className={`replies${repliesLit ? ' is-pointed' : ''}`} role="group" aria-label="Quick answers">
            {/* The answers light up, one after another, when they appear: "tap one of these". */}
            {repliesLit && <PointTag text={T.pointTapOne} />}
            {replies.map((r, i) => (
              <button key={r} type="button" className="reply" style={{ '--i': i } as CSSProperties} onClick={() => send(r)}>{r}</button>
            ))}
          </div>
        )}
        <form className={`chat-input${pointInput ? ' is-pointed' : ''}`} onSubmit={(e: FormEvent) => { e.preventDefault(); send(text) }}>
          {pointInput && <PointTag text={T.pointTypeHere} />}
          {/* Speaking: the microphone beside the box mutes and unmutes (its name shows on hover, and
              Assisa mentions it when they choose to speak). Before choosing: tap to speak. */}
          {live && (
            <button type="button" className={`mic-mute${muted ? ' is-muted' : pointMic ? ' is-pointed' : ''}`} onClick={toggleMute} aria-pressed={muted} aria-label={muted ? T.unmute : T.mute} data-tip={muted ? T.unmute : T.mute}>
              {muted ? (
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 11h-2c0 .74-.16 1.43-.43 2.05l1.47 1.47A6.9 6.9 0 0 0 19 11ZM15 11.17V5a3 3 0 0 0-5.94-.6L15 10.34v.83ZM4.27 3 3 4.27l6 6V11a3 3 0 0 0 4.52 2.59l1.66 1.66A4.95 4.95 0 0 1 7 11H5a7 7 0 0 0 6 6.92V21h2v-3.08c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3Z" fill="currentColor" /></svg>
              ) : (
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" fill="currentColor" /></svg>
              )}
              {/* "This one": named while Assisa explains it. */}
              {pointMic && !muted && <span className="mic-tag" aria-hidden="true">{T.micTag}</span>}
            </button>
          )}
          {micOffered && !live && (
            <button
              type="button"
              className={`mic${voice.listening ? ' is-on' : ''}`}
              onClick={() => {
                if (voice.listening && !voice.speaking && !typing) return voice.stop()
                tryMicAgain()
                cutIn()
                // They asked to speak: she says nothing more until they have.
                takeFloor()
                listenNow()
              }}
              aria-label={voice.listening ? 'Stop listening' : 'Tap to speak'}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" fill="currentColor" /></svg>
            </button>
          )}
          {micBlocked && voice.error && <MicBlocked text={T.micBlockedHelp} />}
          <label className="sr-only" htmlFor={`say-${request.id}`}>{typingLabel}</label>
          <input
            ref={inputRef}
            id={`say-${request.id}`}
            className={`chat-text${prefill ? ' is-prefilled' : ''}`}
            autoComplete="off"
            value={text}
            disabled={!waiting}
            placeholder={waiting ? (isKiosk() && isGuest() ? T.demoTypeHint : typingLabel) : herTurn ? T.liveHerTurn : locked ? T.demoEnded : isKiosk() ? T.liveWaiting : 'Waiting for the staff member…'}
            onChange={(e) => {
              setText(e.target.value)
              unpoint('input')
            }}
          />
          {tool}
          {/* At the kiosk the typing row is one box, and "Send" is its arrow (named for a screen reader, and on hover). */}
          {isKiosk() ? (
            <button type="submit" className={`chat-send${pointSend ? ' is-pointed' : ''}`} disabled={!waiting || !text.trim()} aria-label="Send" title="Send">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 4.600 5.300 11.300l1.400 1.400L11 8.400V20h2V8.400l4.300 4.300 1.400-1.400L12 4.600Z" /></svg>
            </button>
          ) : (
            <button type="submit" className={`chat-send${pointSend ? ' is-pointed' : ''}`} disabled={!waiting || !text.trim()}>Send</button>
          )}
        </form>
        {/* Which services run, and any trouble with them, is shown to staff (staff panel), never here. */}
        {/* For the console; a customer on their own at the kiosk enters their own details, and the
            kiosk demo says it inside the typing box (one row fewer). */}
        {!isKiosk() && <p className="chat-note">Made-up details only, never a real customer.</p>}
      </footer>
      )}
    </section>
  )
}
