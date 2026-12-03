import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useStore, WARN_MS, type View } from '../../app/store'
import { getTheme, setTheme, subscribe } from '../../features/theme/theme'
import { useVoicePreload } from '../../features/voice/useVoice'
import { ReconnectNote, SaveBanner } from '../molecules/SaveState'
import NewRequestButton from '../molecules/NewRequestButton'
import DutySwitch from '../molecules/DutySwitch'

/** "A. Johnson" → "AJ". */
const initials = (name: string) =>
  name
    .split(/[\s.]+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase())
    .slice(0, 2)
    .join('')

/** The page's own name, for the top bar. */
const pageTitle = (view: View) =>
  ({ dashboard: 'Dashboard', requests: 'Requests', request: 'Request', new: 'Helping a customer', forms: 'Forms', form: 'Form' })[view.name]

/** The rail's places: an icon each, a short label for the phone's tab bar, and a tooltip. */
const PLACES = [
  { view: 'dashboard', label: 'Dashboard', short: 'Home', tip: 'Dashboard: who needs you now', also: [] as string[], icon: <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1v-8.5Z" /> },
  { view: 'requests', label: 'Requests', short: 'Requests', tip: 'Requests: every customer, with filters', also: ['request', 'new'], icon: <path d="M4 13.5 6.5 5h11l2.5 8.5M4 13.5V19h16v-5.5M4 13.5h4.5l1 2h5l1-2H20" /> },
  { view: 'forms', label: 'Forms', short: 'Forms', tip: 'Forms: the blank forms Assisa fills in with customers', also: ['form'], icon: <path d="M7 3.5h7l4 4V20.5H7v-17ZM14 3.5V8h4M9.5 12h6M9.5 15.5h6" /> },
] as const

/** Icons only, or names beside them: each person's choice, kept on this device (never needed). */
const WIDE_KEY = 'assisa:rail-wide'
const readWide = () => {
  try {
    return localStorage.getItem(WIDE_KEY) === '1'
  } catch {
    return false
  }
}
const keepWide = (wide: boolean) => {
  try {
    localStorage.setItem(WIDE_KEY, wide ? '1' : '0')
  } catch {
    // Private window or blocked storage: it just isn't remembered.
  }
}

/** Saving, as a small dot in the rail; the words in its tooltip. */
const SAVE_WORDS = { off: '', loading: 'Loading requests…', saving: 'Saving…', saved: 'All changes saved', waiting: 'Not saved yet', refused: 'A change wasn’t saved' }

function SaveDot() {
  const { saving } = useStore()
  if (saving.state === 'off') return null
  const where = saving.storage === 'memory' ? 'Kept until the server restarts' : saving.storage === 'shared' ? 'Kept on the server' : ''
  const words = SAVE_WORDS[saving.state]
  return (
    <span className={`rail-save is-${saving.state}`} data-tip={saving.state === 'saved' && where ? `${words}. ${where}` : words} tabIndex={0} aria-label={words}>
      <i aria-hidden="true" />
      <span className="rail-name" aria-hidden="true">{words}</span>
      <span className="sr-only" role="status" aria-live="polite">{words}</span>
    </span>
  )
}

/** Light or dark, as a rail button with its own tooltip. */
function ThemeButton() {
  const theme = useSyncExternalStore(subscribe, getTheme, () => 'dark' as const)
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button type="button" className="rail-btn" aria-label={`Switch to ${next} theme`} data-tip={`Switch to ${next} theme`} onClick={() => setTheme(next)}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {theme === 'dark' ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
          </>
        ) : (
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
        )}
      </svg>
      <span className="rail-label">Theme</span>
      <span className="rail-name">{next === 'light' ? 'Light theme' : 'Dark theme'}</span>
    </button>
  )
}

/** The avatar in the top bar: who is signed in, and Sign out. With changes the server doesn't have
 *  yet, signing out would clear them from this screen, so it asks first. */
function Account() {
  const { session, signOut, saving } = useStore()
  const [open, setOpen] = useState(false)
  const [confirmOut, setConfirmOut] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  // Closing the menu forgets the question.
  const toggle = (on: boolean) => {
    setOpen(on)
    setConfirmOut(false)
  }
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) return
      setOpen(false)
      setConfirmOut(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      setConfirmOut(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  if (!session) return null
  const atRisk = (saving.state === 'waiting' || saving.state === 'refused') && saving.unsaved > 0
  const out = () => {
    if (atRisk && !confirmOut) return setConfirmOut(true)
    signOut()
  }
  const tag = !session.email ? 'Demo' : session.access === 'manager' ? 'Manager · all branches' : session.role
  return (
    <div className="acct" ref={box}>
      <button type="button" className="acct-btn" aria-label={`Your account: ${session.name}`} data-tip={session.name} aria-haspopup="menu" aria-expanded={open} onClick={() => toggle(!open)}>
        {initials(session.name)}
      </button>
      {open && (
        <div className="acct-menu" role="menu" aria-label="Your account">
          <div className="acct-who">
            <b>{session.name}</b>
            <span>{session.branch}</span>
            <span className={`acct-tag${session.email ? '' : ' is-demo'}`}>{tag}</span>
          </div>
          {confirmOut && atRisk && (
            <p className="acct-warn" role="alert">
              <b>{saving.unsaved === 1 ? 'One request has' : `${saving.unsaved} requests have`} changes that aren’t saved yet.</b> Signing out clears them from this screen. Stay signed in and they are saved as soon as the connection is back.
            </p>
          )}
          <button type="button" role="menuitem" className={`acct-out${confirmOut && atRisk ? ' is-risky' : ''}`} onClick={out}>
            {confirmOut && atRisk ? 'Sign out anyway' : 'Sign out'}
          </button>
        </div>
      )}
    </div>
  )
}

// The staff console frame: a slim rail of places (a tab bar on a phone), a top bar with the page's
// name, On duty and the account menu, the timeout warning, and the page, centred.
export default function Shell({ children }: { children: ReactNode }) {
  // Start downloading the natural voice in the background as soon as staff sign in.
  useVoicePreload()
  const { view, go, remaining, requests } = useStore()
  const draft = view.name === 'new' ? requests.find((r) => r.id === view.id) : undefined
  const [wide, setWide] = useState(readWide)
  const flip = () => {
    keepWide(!wide)
    setWide(!wide)
  }

  return (
    <div className={`shell${wide ? ' is-wide' : ''}`}>
      <aside className="rail">
        <div className="rail-in">
          <div className="rail-top">
            <span className="rail-mark" aria-hidden="true">A</span>
            <span className="rail-name rail-brand">Assisa</span>
          </div>
          <nav className="rail-nav" aria-label="Staff">
            {PLACES.map((p) => {
              const active = view.name === p.view || (p.also as readonly string[]).includes(view.name)
              return (
                <button key={p.view} type="button" className={`rail-btn${active ? ' is-active' : ''}`} aria-label={p.label} aria-current={active ? 'page' : undefined} data-tip={p.tip} onClick={() => go({ name: p.view })}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">{p.icon}</svg>
                  <span className="rail-label">{p.short}</span>
                  <span className="rail-name">{p.label}</span>
                </button>
              )
            })}
          </nav>
          <div className="rail-foot">
            <NewRequestButton disabled={!!draft} />
            <SaveDot />
            <ThemeButton />
            {/* Show or hide the names beside the icons (not on a phone: its tab bar has them) */}
            <button type="button" className="rail-btn rail-toggle" onClick={flip} aria-expanded={wide} aria-label={wide ? 'Collapse the sidebar' : 'Expand the sidebar'} data-tip="Expand: show the names beside the icons">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4.5 5.5h15v13h-15zM9.5 5.5v13M13.5 10l2 2-2 2" />
              </svg>
              <span className="rail-name">Collapse</span>
            </button>
          </div>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <div className="topbar-in">
            <p className="topbar-title">{pageTitle(view)}</p>
            <span className="proto-chip" role="note" tabIndex={0} data-tip="Synthetic data and a mock bank system only. Nothing here is a real customer, request or reference.">
              Prototype
              <span className="sr-only">: synthetic data and a mock bank system only.</span>
            </span>
            <span className="topbar-gap" />
            <DutySwitch />
            <Account />
          </div>
        </header>
        {remaining <= WARN_MS && (
          <div className="timeout-bar" role="alert">
            No activity for a while. You will be signed out in {Math.max(0, Math.ceil(remaining / 1000))}s and this screen will be cleared. Move the mouse or press a key to stay signed in.
          </div>
        )}
        <ReconnectNote />
        <SaveBanner />
        <main className="main" id="main">{children}</main>
      </div>
    </div>
  )
}
