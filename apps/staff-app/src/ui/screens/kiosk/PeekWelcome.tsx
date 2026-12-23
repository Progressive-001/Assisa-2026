// The /try welcome (design F): Assisa's hello, "What did you come for?", her wave, one pill for each
// thing the demo offers, one short line and the privacy note, and the bank's form waiting at the bottom
// edge. A tap on a pill starts in the language on screen and goes straight to what that choice does
// (KioskB gives each pill its `go`); the form slides up first. Only the demo at /try shows this: the
// branch kiosk's welcome (Welcome.tsx) is unchanged.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { partOfDay } from '../../../features/assistant/agent'
import { linesFor, type Language } from '../../../features/language/lines'
import { formatTime } from '../../../lib/format'
import PrivacyNote from '../../atoms/PrivacyNote'
import { demosLeftLine } from './DemoClock'
import { Icon } from './icons'
import { reduceMotion } from './shared'
import { Svg } from './Svg'

/** One pill: a thing the demo offers. `go` starts in the language and does what the tile did. */
export type PeekChoice = {
  id: string
  kind: 'form' | 'money' | 'upload'
  label: (lang: Language) => string
  go: (lang: Language) => void
}

export type PeekSpent = { backAt: number; onNext: () => void }

const LANGS: { id: Language; native: string }[] = [
  { id: 'en', native: 'English' },
  { id: 'pcm', native: 'Pidgin' },
]
/** In the switch as the design has them, but not built yet: greyed, and they do nothing. */
const LANGS_SOON = [
  { id: 'yo', native: 'Yorùbá' },
  { id: 'ig', native: 'Igbo' },
  { id: 'ha', native: 'Hausa' },
]

/** How long the form takes to slide up before the app goes on. None with reduced motion, nor in tests. */
export const SLIDE_MS = 700
const slideMs = () => (reduceMotion() || import.meta.env.MODE === 'test' ? 0 : SLIDE_MS)

/**
 * A phone or a tablet's language button: the language on show with a small arrow, and the list
 * opens on a tap. The welcome draws it in the bar, and so does every dark step after it.
 */
export function LangPick({ value, onChange, soon }: { value: Language; onChange: (l: Language) => void; soon: string }) {
  return (
    <span className="kp-langpick">
      <span aria-hidden="true">{LANGS.find((l) => l.id === value)?.native}</span>
      <select aria-label="Language" value={value} onChange={(e) => onChange(e.target.value as Language)}>
        {LANGS.map((l) => (
          <option key={l.id} value={l.id} lang={l.id}>
            {l.native}
          </option>
        ))}
        {LANGS_SOON.map((l) => (
          <option key={l.id} value={l.id} lang={l.id} disabled>
            {`${l.native}: ${soon}`}
          </option>
        ))}
      </select>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 9l6 6 6-6" />
      </svg>
    </span>
  )
}

/** The pill's sign: a form, a card, or an arrow up. */
const PILL_ICON = {
  form: (
    <>
      <path d="M7 3h8l4 4v14H7z" />
      <path d="M15 3v4h4" />
      <path d="M10 13h6" />
      <path d="M10 17h6" />
    </>
  ),
  money: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 10h18" />
      <path d="M7 15h4" />
    </>
  ),
  upload: (
    <>
      <path d="M12 16V5" />
      <path d="M7 10l5-5 5 5" />
      <path d="M5 19h14" />
    </>
  ),
} as const

/** Her line: flat, with the wave in the middle (the design's own path). */
const WAVE = 'M-15 22H200C210 22 212 8 220 8S230 36 238 36S248 3 256 3S266 41 274 41S284 12 292 12S300 30 308 30S316 22 326 22H541'

const OTHER_BOXES = ['FIRST NAME', 'OTHER NAMES (OPTIONAL)', 'DATE OF BIRTH', 'STATE OF ORIGIN', 'BVN']

export function PeekWelcome({ choices, spent, speaking, onChoose, langSlot, demosLeft }: {
  choices: PeekChoice[]
  /** Both demos used: said here, kindly, with when they are back and the one thing to do meanwhile. */
  spent?: PeekSpent
  /** The language she is saying her hello in now, if she is. */
  speaking?: Language
  /** The visitor answered her (a language or a pill): she stops her hello. */
  onChoose: () => void
  /** Where the English / Pidgin switch goes: the top bar (the slot KioskB keeps there). Until there is one (the first draw, or no bar), the switch is drawn here. */
  langSlot?: HTMLElement | null
  /** How many demos are left: said under the notes on a phone, where the bar has no room for it. */
  demosLeft?: number
}) {
  // The screen stays in English until the visitor chooses the other language on the switch.
  const [chosen, setChosen] = useState<Language>()
  const [rising, setRising] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const paper = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const shown: Language = chosen ?? 'en'
  const T = linesFor(shown)

  const pick = (c: PeekChoice) => {
    if (rising) return
    onChoose()
    const ms = slideMs()
    if (!ms) return c.go(shown)
    // The form rises to just under the bar while the words above it fade, then the app goes on.
    const here = paper.current?.getBoundingClientRect().top ?? 0
    const top = root.current?.getBoundingClientRect().top ?? 0
    root.current?.style.setProperty('--kp-rise', `${Math.max(0, here - top - 72)}px`)
    setRising(true)
    timer.current = window.setTimeout(() => c.go(shown), ms)
  }
  const choose = (l: Language) => {
    setChosen(l)
    onChoose()
  }
  const hello = `${T.kioskGood({ partOfDay: partOfDay() })} ${T.kioskIAm}`
  // A wide screen: every language side by side, in the middle of the bar. A phone or a tablet: one
  // button that opens the list (the design's "English" with its small arrow).
  const switcher = (
    <>
      <div className="kb-langs" role="group" aria-label="Language">
        {LANGS.map((l) => (
          <button key={l.id} type="button" lang={l.id} className={`kb-lang${shown === l.id ? ' is-on' : ''}`} aria-pressed={shown === l.id} onClick={() => choose(l.id)}>
            {l.native}
          </button>
        ))}
        {LANGS_SOON.map((l) => (
          <button key={l.id} type="button" lang={l.id} className="kb-lang is-soon" disabled title={T.kioskSoon} aria-label={`${l.native}: ${T.kioskSoon}`}>
            {l.native}
          </button>
        ))}
      </div>
      <LangPick value={shown} onChange={choose} soon={T.kioskSoon} />
    </>
  )

  return (
    <div ref={root} className={`kb-welcome kd-peek${rising ? ' is-rising' : ''}`}>
      {langSlot ? createPortal(switcher, langSlot) : <div className="kp-langrow">{switcher}</div>}

      <div className="kp-main">
        {spent ? (
          <div className="kp-top" lang={shown}>
            <h1 key={shown} className="kp-title is-small">
              {hello}
            </h1>
            <div className="kd-spent" role="status">
              <p>{T.demoSpent({ time: spent.backAt ? formatTime(spent.backAt) : '' })}</p>
              <button type="button" className="kb-start" onClick={spent.onNext}>
                {T.demoSpentNext}
                <Svg>{Icon.arrow}</Svg>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="kp-top" lang={shown}>
              <p key={`${shown}-hello`} className="kp-greet">
                {hello}
              </p>
              <h1 key={shown} className="kp-title">
                {T.kioskForm}
              </h1>
              <div className={`kp-wave${speaking ? ' is-speaking' : ''}`} aria-hidden="true">
                <svg viewBox="-17 0 560 44" fill="none" focusable="false">
                  <path d={WAVE} stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="kp-pills" role="group" aria-label={T.kioskForm}>
                {choices.map((c) => (
                  <button key={c.id} type="button" className={`kp-pill${c.kind === 'upload' ? ' is-upload' : ''}`} onClick={() => pick(c)}>
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      {PILL_ICON[c.kind]}
                    </svg>
                    <span>{c.label(shown)}</span>
                  </button>
                ))}
              </div>
              <div className="kp-notes">
                <p className="kp-tap">
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="3" width="6" height="11" rx="3" />
                    <path d="M5 11a7 7 0 0 0 14 0" />
                    <path d="M12 18v3" />
                  </svg>
                  {T.demoTapOne}
                </p>
                {/* The design's one line, with no link under the pills. */}
                <PrivacyNote className="kd-privacy kp-privacy" href="">{T.demoPrivacy}</PrivacyNote>
                {demosLeft !== undefined && <span className="kp-demos">{demosLeftLine(demosLeft)}</span>}
              </div>
            </div>

            {/* The bank's form, waiting at the bottom edge: a drawing, not a form to fill. */}
            <div className="kp-shelf" aria-hidden="true">
            <div ref={paper} className="kp-paper">
              <div className="kp-sheet">
                <div className="kp-head">
                  <span className="kp-logo">S</span>
                  <span className="kp-bank">
                    <b>SANDBOX BANK PLC</b>
                    <small>Account Opening Form: Individual</small>
                  </span>
                  <em className="kp-synth">SYNTHETIC: NOT A REAL BANK FORM</em>
                </div>
                <div className="kp-band">A. PERSONAL DETAILS</div>
                <div className="kp-grid">
                  <div className="kp-field">
                    <span>SURNAME</span>
                    <div className="kp-box is-now">
                      <div className="kp-hand">
                      <svg className="kp-arrow" width="20" height="22" viewBox="24 12 68 68" fill="none">
                        <path d="M31.1 13.1C27.5 12.1 24.2 15.6 25.4 19.1L41.3 73.2C42.8 78.4 46.2 81.1 50.1 80.1C53.1 79.3 55 77.1 56.1 73.2L62.1 52.1L85.8 43.8C89.7 42.4 92.3 39.7 92.1 36.1C91.9 32.8 89.8 30.4 86.3 29.3L31.1 13.1Z" />
                      </svg>
                      <svg className="kp-beam" width="16" height="28" viewBox="0 0 16 28" fill="none">
                        <path d="M2 2H6.5C7.4 2 8 2.5 8 3.2C8 2.5 8.6 2 9.5 2H14V5H9.5V23H14V26H9.5C8.6 26 8 25.5 8 24.8C8 25.5 7.4 26 6.5 26H2V23H6.5V5H2Z" />
                      </svg>
                      <span className="kp-tag">Assisa pilot</span>
                      </div>
                    </div>
                  </div>
                  {OTHER_BOXES.map((label) => (
                    <div key={label} className="kp-field">
                      <span>{label}</span>
                      <div className="kp-box" />
                    </div>
                  ))}
                </div>
                <div className="kp-gender">
                  <span>GENDER</span>
                  <span>
                    <i />
                    Male
                  </span>
                  <span>
                    <i />
                    Female
                  </span>
                </div>
                <div className="kp-band">B. CONTACT DETAILS</div>
                <div className="kp-grid">
                  {['PHONE NUMBER', 'EMAIL ADDRESS (OPTIONAL)', 'HOME ADDRESS', 'CITY OR TOWN'].map((label) => (
                    <div key={label} className="kp-field">
                      <span>{label}</span>
                      <div className="kp-box" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
