// The welcome: Assisa's hello, one tap to start in English or Pidgin, and the languages row.
import { useEffect, useRef, useState } from 'react'
import { partOfDay } from '../../../features/assistant/agent'
import { LANGUAGES_SOON } from '../../../features/kiosk/kiosk'
import { noteTurn, startLanguage, type Turned } from '../../../features/kiosk/welcomeTurn'
import { linesFor, type Language } from '../../../features/language/lines'
import { formatTime } from '../../../lib/format'
import PointTag from '../../atoms/PointTag'
import PrivacyNote from '../../atoms/PrivacyNote'
import TurnLine from '../../atoms/TurnLine'
import KioskWelcomeArt from '../../molecules/KioskWelcomeArt'
import { Icon } from './icons'
import { PeekWelcome, type PeekChoice, type PeekSits } from './PeekWelcome'
import { Svg } from './Svg'

const LANGS: { id: Language; native: string }[] = [
  { id: 'en', native: 'English' },
  { id: 'pcm', native: 'Pidgin' },
]
/** On the welcome, quietly: the languages still to come. */
const SOON = LANGUAGES_SOON.join(' · ')

/** While nobody is using it: Assisa's hello, large, in English and Pidgin by turns, and one tap to
 *  start, each button in its own language (the one on screen now is ringed). Few words: her hello,
 *  the two starts, and one quiet row under them. She says nothing here (a busy hall). The demo says it is
 *  one, and that its details are made up; there she says her hello aloud, in English and then in
 *  Pidgin (the words on screen are in the language she is speaking), and a speaker button says it again.
 *  The Start button is the same one across turns. A tap just after the screen turns starts in the language
 *  the visitor was reading, not the new one (`startLanguage`), and the turns wait while the pointer is on
 *  Start or it has the keyboard. */
type WelcomeProps = {
  onStart: (lang: Language) => void
  /** The demo, with both demos spent: said here, kindly, with when they are back (`backAt`) and the
   *  one thing to do meanwhile (`onNext`), in place of a Start that would lead to a locked box. */
  spent?: { backAt: number; onNext: () => void }
  /** She has said "Tap Start": the button lights up, with a tag. */
  point?: boolean
  demo: boolean
  /** The language she is saying her hello in now, if she is. */
  speaking?: Language
  heard: boolean
  /** Hear her hello again (in the language on screen, on the /try welcome). */
  onHear: (lang?: Language) => void
  /** The customer chose a language on the switch (she stops her hello: they have answered it). */
  onChoose: () => void
  /** The /try demo's welcome (design F): a pill for each choice, in place of Start and the turns. */
  peek?: PeekChoice[]
  /** The /try welcome's switch is drawn in the top bar, in this slot (until there is one, it is drawn in the welcome). */
  langSlot?: HTMLElement | null
  /** The /try welcome on a phone says how many demos are left under its notes (the bar has no room). */
  demosLeft?: number
  /** The /try welcome's second question, after "A money problem". */
  sits?: PeekSits
  /** The /try welcome: the language it opens in (the one last chosen on it), and a change of it. */
  startIn?: Language
  onLanguage?: (l: Language) => void
}

/** The welcome: the demo at /try shows the pills (`peek`); the branch kiosk, and the website's
 *  walkthrough, show the one Start button. */
export function Welcome(props: WelcomeProps) {
  const { peek, spent, speaking, onChoose, langSlot, demosLeft, sits, startIn, onLanguage } = props
  if (peek) return <PeekWelcome choices={peek} spent={spent} speaking={speaking} onChoose={onChoose} langSlot={langSlot} demosLeft={demosLeft} sits={sits} startIn={startIn} onLanguage={onLanguage} />
  return <StartWelcome {...props} />
}

function StartWelcome({ onStart, demo, speaking, heard, onHear, onChoose, point = false, spent }: WelcomeProps) {
  const [turn, setTurn] = useState(0)
  // The language the customer chose on the switch: the screen stays in it.
  const [chosen, setChosen] = useState<Language>()
  // The pointer is on Start, or it has the keyboard: the screen holds its language.
  const [held, setHeld] = useState(false)
  // The languages take turns, but not while she speaks, not once the customer has chosen, not
  // under a notice they are reading (the demos are spent), and not while they are on Start.
  const still = !!speaking || !!chosen || !!spent || held
  useEffect(() => {
    if (still) return
    const t = window.setInterval(() => setTurn((n) => n + 1), 4000)
    return () => window.clearInterval(t)
  }, [still])
  // The screen is in one language at a time, with one way to start, in that language: the one the
  // customer chose; else the one she is speaking (English, then Pidgin); else each in turn.
  const shown: Language = chosen ?? speaking ?? LANGS[turn % LANGS.length].id
  // The language on screen before the last turn, and when it turned: a tap just after a turn is
  // still meant for the words the visitor was reading. (The page's own clock: it never jumps.)
  const turned = useRef<Turned>({ shown, at: 0 })
  useEffect(() => {
    turned.current = noteTurn(turned.current, shown, performance.now())
  }, [shown])
  const start = () => {
    const now = performance.now()
    // Noted again here: a tap can land in the moment after a turn is drawn and before it is noted.
    const last = noteTurn(turned.current, shown, now)
    onStart(startLanguage({ shown, before: last.before, turnedAt: last.at, now, chosen }))
  }
  // While the demos are spent Start is gone, and can't say the pointer left it: when it comes back,
  // nothing is held.
  const gone = !!spent
  useEffect(() => {
    if (gone) return () => setHeld(false)
  }, [gone])
  const choose = (l: Language) => {
    setChosen(l)
    onChoose()
  }
  // Hearing her hello again: she says it in each language, and the screen follows her.
  const hearAgain = () => {
    setChosen(undefined)
    onHear()
  }
  const T = linesFor(shown)
  // Her name, marked in the brand's colour, wherever the line has it.
  const [before, after] = T.kioskIAm.split('Assisa')
  return (
    <div className="kb-welcome">
      <div className="kb-wgrid">
        <div className="kb-wcol">
          {demo && !spent && (
            <p className="kd-wdemo">
              <span>
                <b>1</b>Be the customer
              </span>
              <Svg>{Icon.arrow}</Svg>
              <span>
                <b>2</b>Then the bank’s staff
              </span>
            </p>
          )}

          <h1 key={shown} className="kb-hello" lang={shown}>
            <span className="kb-gm">{T.kioskGood({ partOfDay: partOfDay() })}</span>
            <br />
            {after === undefined ? (
              T.kioskIAm
            ) : (
              <>
                {before}
                <mark className="kb-name">Assisa</mark>
                {after}
              </>
            )}
            {!spent && (
              <>
                <br />
                {T.kioskWelcome}
              </>
            )}
          </h1>
          {spent ? (
            <div className="kd-spent" role="status" lang={shown}>
              <p>{T.demoSpent({ time: spent.backAt ? formatTime(spent.backAt) : '' })}</p>
              <button type="button" className="kb-start" onClick={spent.onNext}>
                {T.demoSpentNext}
                <Svg>{Icon.arrow}</Svg>
              </button>
            </div>
          ) : (
            <>
              <div className={`kb-wvoice${speaking ? ' is-speaking' : ''}`}>
                <div className="kb-wline" aria-hidden="true">
                  <TurnLine state={speaking ? 'speaking' : 'waiting'} label={T.kioskWelcome} onTap={() => {}} disabled />
                </div>
                {demo && (
                  <button type="button" className={`kd-hear${heard ? ' is-heard' : ''}`} onClick={hearAgain} aria-label={heard ? T.demoHearAgain : T.demoHear} data-tip={heard ? T.demoHearAgain : T.demoHear}>
                    <Svg>{Icon.sound}</Svg>
                  </button>
                )}
              </div>
              {/* One way to start, in the language on screen. */}
              <div className="kb-starts">
                <button
                  type="button"
                  lang={shown}
                  className={`kb-start${point ? ' is-pointed' : ''}`}
                  onClick={start}
                  onPointerEnter={() => setHeld(true)}
                  onPointerLeave={() => setHeld(false)}
                  onFocus={() => setHeld(true)}
                  onBlur={() => setHeld(false)}
                >
                  {point && <PointTag text={T.pointTapHere} />}
                  <span key={shown} className="kb-start-words">
                    {T.kioskStartIn}
                  </span>
                  <Svg>{Icon.arrow}</Svg>
                </button>
              </div>
            </>
          )}
          {/* The languages, on a row of their own that never moves: choose one without waiting for
              the screen to turn (room for more of them); then the ones still to come. */}
          <div className="kb-langrow">
            <div className="kb-langs" role="group" aria-label="Language">
              {LANGS.map((l) => (
                <button key={l.id} type="button" lang={l.id} className={`kb-lang${shown === l.id ? ' is-on' : ''}`} aria-pressed={shown === l.id} onClick={() => choose(l.id)}>
                  {l.native}
                </button>
              ))}
            </div>
            <p className="kb-wsoon">
              <Svg>{Icon.globe}</Svg>
              {SOON}
              <span>{T.kioskSoon}</span>
            </p>
          </div>
          {!spent && (
            <ul className="kb-promise">
              <li>
                <Svg>{Icon.mic}</Svg>
                {T.kioskPromiseTalk}
              </li>
              {/* The demo's own line under this says what happens to what they say. */}
              {!demo && (
                <li>
                  <Svg>{Icon.lock}</Svg>
                  {T.kioskPromiseCleared}
                </li>
              )}
            </ul>
          )}
          {demo && !spent && <PrivacyNote className="kd-privacy">Use made-up details only. Your words are sent out only to be understood. We don’t keep them.</PrivacyNote>}
        </div>
        <KioskWelcomeArt />
      </div>
    </div>
  )
}
