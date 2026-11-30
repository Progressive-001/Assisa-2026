import { useEffect, useRef, useState } from 'react'
import { linesFor, type Language } from '../../features/language/lines'
import { setVoiceSettings } from '../../features/voice/settings'

/**
 * The three-dot menu in the kiosk's top bar, and everything that is not the conversation: the
 * sound, the language, help from a staff member, and starting over.
 *
 * It is one menu because the bar cannot hold five buttons on a tablet without reading as a control
 * panel. What a visitor might touch in passing (the sound) and what they reach for once (the
 * language, a fresh start) all live behind the same three dots, which leaves the bar with the two
 * things that must be seen at a glance: what this is, and how many demos are left.
 *
 * It is the customer's menu, and only that. How Assisa is set up on this tablet (the service that
 * speaks, the one that listens, how she reads a message, what each costs) belongs to the staff, in
 * the staff console: none of it is here, at the kiosk or in the demo. The sound is the one thing a
 * customer changes, and the kiosk puts it back on for the next customer (KioskScreen).
 *
 * It sits over the page rather than replacing it: someone half-way through the form opens it,
 * changes the language, closes it, and is back on their form exactly where they left it.
 */
export default function KioskMenu({ lang, sound, sure, onLang, onHelp, onStartOver }: {
  lang: Language
  sound: boolean
  /** "Start over" has been tapped once: the row now asks for the second tap. */
  sure: boolean
  /** Another language, at any point (the kiosk and its demo): only the ones Assisa speaks today,
   *  never one that is still to come. Left out where there is no conversation to change. */
  onLang?: (lang: Language) => void
  /** Only where there is a staff member to get (a kiosk in a branch, not the demo). */
  onHelp?: () => void
  onStartOver?: () => void
}) {
  const T = linesFor(lang)
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLSpanElement>(null)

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

      {open && <Panel lang={lang} sound={sound} sure={sure} onLang={onLang} onHelp={onHelp} onStartOver={onStartOver} onClose={() => setOpen(false)} />}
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
export function Panel({ lang, sound, sure, onLang, onHelp, onStartOver, onClose }: {
  lang: Language
  sound: boolean
  sure: boolean
  onLang?: (lang: Language) => void
  onHelp?: () => void
  onStartOver?: () => void
  onClose: () => void
}) {
  const T = linesFor(lang)
  return (
    <div className="kb-menu" role="menu" aria-label={T.kioskMenuBar}>
      <p className="kb-menu-title">{T.kioskMenuBar}</p>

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

      {/* A staff member, when the conversation is not enough: their form waits for them, hidden. */}
      {onHelp && (
        <button
          type="button"
          className="kb-set"
          role="menuitem"
          onClick={() => {
            onClose()
            onHelp()
          }}
        >
          <span className="kb-set-icon" aria-hidden="true">
            {Icon.help}
          </span>
          <span className="kb-set-body">
            <span>{T.kioskMenuHelp}</span>
            <small>{T.kioskHelpTitle}</small>
          </span>
        </button>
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
  help: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM5 13h14l2 4v2h-2v3h-2v-3H7v3H5v-3H3v-2l2-4Z" />
    </svg>
  ),
  restart: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8Z" />
    </svg>
  ),
}
