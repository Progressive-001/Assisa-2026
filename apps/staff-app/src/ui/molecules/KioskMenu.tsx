import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import VoiceSettings from '../organisms/VoiceSettings'
import { linesFor, type Language } from '../../features/language/lines'
import { setVoiceSettings, useVoiceSettings } from '../../features/voice/settings'
import { useVoice } from '../../features/voice/useVoice'
import { PROVIDER_NAMES, type Provider } from '../../features/voice/tts/cloudTts'

/**
 * The three-dot menu in the kiosk's top bar, and everything that is not the conversation: which
 * voice she uses, how she understands, the sound, the language, and starting over.
 *
 * It is one menu because the bar cannot hold five buttons on a tablet without reading as a control
 * panel. What a visitor might touch in passing (the sound) and what they reach for once (the
 * language, a fresh start) all live behind the same three dots, which leaves the bar with the two
 * things that must be seen at a glance: what this is, and how many demos are left.
 *
 * The two voice pickers open the same voice settings the staff console has (VoiceSettings), so
 * there is one place that decides what each choice means — a visitor picking their voice in the
 * demo chooses from the real list, not a copy of it that can drift away from it.
 *
 * It sits over the page rather than replacing it: someone half-way through the form opens it, picks
 * a voice, closes it, and is back on their form exactly where they left it.
 */
export default function KioskMenu({ lang, sound, sure, onLang, onStartOver }: {
  lang: Language
  sound: boolean
  /** "Start over" has been tapped once: the row now asks for the second tap. */
  sure: boolean
  /** Only the kiosk, not the demo: the visitor picks a language on the way in, the staff kiosk does not. */
  onLang?: (lang: Language) => void
  onStartOver?: () => void
}) {
  const T = linesFor(lang)
  const [open, setOpen] = useState(false)
  const [picking, setPicking] = useState(false)
  const wrap = useRef<HTMLSpanElement>(null)
  // The kiosk itself: the panel is drawn there, not inside this small inline wrap.
  const [kioskRoot, setKioskRoot] = useState<HTMLElement | null>(null)
  useEffect(() => setKioskRoot(wrap.current?.closest<HTMLElement>('.kiosk') ?? null), [])
  const settings = useVoiceSettings()
  const voice = useVoice()
  // "Hear a sample" says her line in whichever voice is chosen, so a visitor can pick by ear.
  const preview = useCallback((sample: string) => voice.speak([sample]), [voice])

  // Clicking anywhere else closes the menu, as a menu should.
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const voiceName = PROVIDER_NAMES[settings.provider as Provider] ?? 'OpenAI'
  const understood = settings.understand === 'ai' ? T.kioskMenuSmart : T.kioskMenuRules

  return (
    <span className="kb-menu-wrap" ref={wrap}>
      <button
        type="button"
        className={`kb-tool kb-menu-dots${open ? ' is-on' : ''}`}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={T.kioskMenuBar}
        title={T.kioskMenuBar}
        data-tip={open ? undefined : T.kioskMenuBarTip}
        onClick={() => setOpen((o) => !o)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="5" r="2.1" fill="currentColor" />
          <circle cx="12" cy="12" r="2.1" fill="currentColor" />
          <circle cx="12" cy="19" r="2.1" fill="currentColor" />
        </svg>
      </button>

      {open && (
        <Panel
          lang={lang}
          sound={sound}
          sure={sure}
          voiceName={voiceName}
          understood={understood}
          onLang={onLang}
          onStartOver={onStartOver}
          onPick={() => {
            setOpen(false)
            setPicking(true)
          }}
          onClose={() => setOpen(false)}
        />
      )}

      {/* Kept out of the wrap: the wrap is an inline span sized to the button, and an absolutely
          positioned panel inside it collapses to the button's own height. It is portalled into the
          kiosk instead, which is what it should be measured against. */}
      {picking && kioskRoot && createPortal(<VoiceSettings onPreview={preview} onClose={() => setPicking(false)} />, kioskRoot)}
    </span>
  )
}

/** The languages the kiosk offers, and what each calls itself. */
const LANGS: { id: Language; native: string }[] = [
  { id: 'en', native: 'English' },
  { id: 'pcm', native: 'Pidgin' },
]

/**
 * The menu itself: a panel of one-line choices over the page. Split out from the button so it can
 * be drawn (and read) without opening anything.
 */
export function Panel({ lang, sound, sure, voiceName, understood, onLang, onStartOver, onPick, onClose }: {
  lang: Language
  sound: boolean
  sure: boolean
  voiceName: string
  understood: string
  onLang?: (lang: Language) => void
  onStartOver?: () => void
  onPick: () => void
  onClose: () => void
}) {
  const T = linesFor(lang)
  return (
    <div className="kb-menu" role="menu" aria-label={T.kioskMenuBar}>
      {/* A card, not a list: each setting is one line of "what it is" and "what it is set to",
          with the whole line the thing you tap. Three settings, three lines — a visitor does not
          have to read a menu to find out that her voice is OpenAI. */}
      <p className="kb-menu-title">{T.kioskMenuBar}</p>

      <button type="button" className="kb-set" role="menuitem" onClick={onPick}>
        <span className="kb-set-icon" aria-hidden="true">
          {Icon.voice}
        </span>
        <span className="kb-set-body">
          <small>{T.kioskMenuVoice}</small>
          <span>{voiceName}</span>
        </span>
        <Chevron text={T.kioskMenuChange} />
      </button>

      <button type="button" className="kb-set" role="menuitem" onClick={onPick}>
        <span className="kb-set-icon" aria-hidden="true">
          {Icon.understand}
        </span>
        <span className="kb-set-body">
          <small>{T.kioskMenuUnderstand}</small>
          <span>{understood}</span>
        </span>
        <Chevron text={T.kioskMenuChange} />
      </button>

      {/* The sound is a switch, not a page: it says what it is set to, and flipping it is the
          whole interaction. */}
      <button
        type="button"
        className={`kb-set is-switch${sound ? ' is-on' : ''}`}
        role="menuitemcheckbox"
        aria-checked={sound}
        onClick={() => setVoiceSettings({ sound: !sound })}
      >
        <span className="kb-set-icon" aria-hidden="true">
          {sound ? Icon.sound : Icon.mute}
        </span>
        <span className="kb-set-body">
          <small>{T.kioskMenuSound}</small>
          <span>{sound ? T.kioskSoundOn : T.kioskSoundOff}</span>
        </span>
        <span className="kb-switch" aria-hidden="true">
          <i />
        </span>
      </button>

      {onLang && (
        <>
          <p className="kb-menu-k">{T.kioskMenuLanguage}</p>
          <div className="kb-seg" role="group" aria-label={T.kioskMenuLanguage}>
            {LANGS.map((l) => (
              <button
                key={l.id}
                type="button"
                className={`kb-seg-btn${lang === l.id ? ' is-on' : ''}`}
                role="menuitemradio"
                aria-checked={lang === l.id}
                onClick={() => {
                  onClose()
                  onLang(l.id)
                }}
              >
                {l.native}
              </button>
            ))}
          </div>
        </>
      )}

      {/* "Start over" asks twice, and the menu must survive the first tap: closing on the tap would
          hide the question it just asked. The second tap clears, and everything closes. */}
      {onStartOver && (
        <button
          type="button"
          className={`kb-set is-start${sure ? ' is-sure' : ''}`}
          role="menuitem"
          onClick={() => {
            if (sure) onClose()
            onStartOver()
          }}
        >
          <span className="kb-set-icon" aria-hidden="true">
            {Icon.restart}
          </span>
          <span className="kb-set-body">
            <span>{sure ? T.kioskStartOverSure : T.kioskStartOver}</span>
            {!sure && <small>{T.kioskMenuStartOverHint}</small>}
          </span>
        </button>
      )}
    </div>
  )
}

/** The icons the card draws itself: it is a menu, not another icon set. */
const Icon = {
  voice: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12 2a3.5 3.5 0 0 0-3.5 3.5v6a3.5 3.5 0 0 0 7 0v-6A3.5 3.5 0 0 0 12 2Zm5.5 9.5a5.5 5.5 0 0 1-11 0H4.5a7.5 7.5 0 0 0 6.5 7.4V22h2v-3.1a7.5 7.5 0 0 0 6.5-7.4h-2Z" />
    </svg>
  ),
  understand: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12 3a7 7 0 0 0-4 12.7V19a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-3.3A7 7 0 0 0 12 3Zm-2 8.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm4 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3ZM9.5 14.5a3.5 3.5 0 0 0 5 0l-1.3-1.4a1.6 1.6 0 0 1-2.4 0l-1.3 1.4Z" />
    </svg>
  ),
  sound: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M3 9v6h4l5 5V4L7 9H3Zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4ZM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6Z" />
    </svg>
  ),
  mute: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M3 9v6h4l5 5V4L7 9H3Zm13.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4 2.7 2.7-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4-2.7-2.7Z" />
    </svg>
  ),
  restart: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8Z" />
    </svg>
  ),
}

/** The "Change ›" end of a setting: a word for what tapping does, and where it goes. */
function Chevron({ text }: { text: string }) {
  return (
    <span className="kb-set-go" aria-hidden="true">
      {text}
      <svg viewBox="0 0 24 24">
        <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" />
      </svg>
    </span>
  )
}
