import { useState, type ReactNode } from 'react'
import { useStore, WARN_MS } from '../../app/store'
import { useVoicePreload } from '../../features/voice/useVoice'
import ThemeToggle from '../atoms/ThemeToggle'
import { SaveBanner, SaveIndicator } from '../molecules/SaveState'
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

// The staff console frame: sidebar, who is signed in, prototype banner, timeout warning.
export default function Shell({ children }: { children: ReactNode }) {
  // Start downloading the natural voice in the background as soon as staff sign in.
  useVoicePreload()
  const { session, signOut, view, go, remaining, requests, saving } = useStore()
  // Changes the server doesn't have yet: signing out would clear them from this screen, so ask first.
  const [confirmOut, setConfirmOut] = useState(false)
  const atRisk = (saving.state === 'waiting' || saving.state === 'refused') && saving.unsaved > 0
  const out = () => {
    if (atRisk && !confirmOut) return setConfirmOut(true)
    signOut()
  }
  const draft = view.name === 'new' ? requests.find((r) => r.id === view.id) : undefined
  const nav = [
    { label: 'Dashboard', active: view.name === 'dashboard', onClick: () => go({ name: 'dashboard' }) },
    { label: 'Requests', active: view.name === 'requests' || view.name === 'request', onClick: () => go({ name: 'requests' }) },
    { label: 'Forms', active: view.name === 'forms' || view.name === 'form', onClick: () => go({ name: 'forms' }) },
  ]

  return (
    <div className="shell">
      <aside className="side">
        <div className="logo"><span className="logo-mark">A</span>Assisa</div>
        <NewRequestButton className="secondary side-new" disabled={!!draft} />
        <nav aria-label="Staff">
          {nav.map((item) => (
            <button key={item.label} type="button" className={item.active ? 'active' : ''} aria-current={item.active ? 'page' : undefined} onClick={item.onClick}>
              {item.label}
            </button>
          ))}
        </nav>
        <SaveIndicator />
        <div className="side-foot">
          <div className="side-actions">
            <ThemeToggle />
          </div>
        </div>
      </aside>

      <div className="main-col">
        {session && (
          <header className="staff-bar" aria-label="Your session">
            <span className="staff-avatar" aria-hidden="true">{initials(session.name)}</span>
            <p className="staff-who">
              <span className="staff-label">Signed in as</span>
              <b>{session.name}</b>
              <span className="staff-sep" aria-hidden="true">·</span>
              <span>{session.branch}</span>
              <span className={`staff-tag${session.email ? '' : ' is-demo'}`}>{!session.email ? 'Demo' : session.access === 'manager' ? 'Manager · all branches' : session.role}</span>
            </p>
            <DutySwitch />
            <button type="button" className="ghost small-btn staff-out" onClick={out}>{confirmOut && atRisk ? 'Sign out anyway' : 'Sign out'}</button>
          </header>
        )}
        {confirmOut && atRisk && (
          <p className="out-warn" role="alert">
            <b>{saving.unsaved === 1 ? 'One request has' : `${saving.unsaved} requests have`} changes that aren’t saved yet.</b> Signing out clears them from this screen. Stay signed in and they are saved as soon as the connection is back.
          </p>
        )}
        <div className="proto-bar" role="note">
          <span className="mono">PROTOTYPE</span> Synthetic data and a mock bank system only. Nothing here is a real customer, request or reference.
        </div>
        {remaining <= WARN_MS && (
          <div className="timeout-bar" role="alert">
            No activity for a while. You will be signed out in {Math.max(0, Math.ceil(remaining / 1000))}s and this screen will be cleared. Move the mouse or press a key to stay signed in.
          </div>
        )}
        <SaveBanner />
        <main className="main" id="main">{children}</main>
      </div>
    </div>
  )
}
