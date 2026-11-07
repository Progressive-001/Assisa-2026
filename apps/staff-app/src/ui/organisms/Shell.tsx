import type { ReactNode } from 'react'
import { useStore, WARN_MS } from '../../app/store'
import { useVoicePreload } from '../../features/voice/useVoice'
import ThemeToggle from '../atoms/ThemeToggle'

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
  const { session, signOut, view, go, startRequest, remaining, requests } = useStore()
  const draft = view.name === 'new' ? requests.find((r) => r.id === view.id) : undefined
  const nav = [
    { label: 'Dashboard', active: view.name === 'dashboard', onClick: () => go({ name: 'dashboard' }) },
    { label: 'Requests', active: view.name === 'requests' || view.name === 'request', onClick: () => go({ name: 'requests' }) },
  ]

  return (
    <div className="shell">
      <aside className="side">
        <div className="logo"><span className="logo-mark">A</span>Assisa</div>
        <button type="button" className="secondary side-new" onClick={startRequest} disabled={!!draft}>
          + New assisted request
        </button>
        <nav aria-label="Staff">
          {nav.map((item) => (
            <button key={item.label} type="button" className={item.active ? 'active' : ''} aria-current={item.active ? 'page' : undefined} onClick={item.onClick}>
              {item.label}
            </button>
          ))}
        </nav>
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
            <button type="button" className="ghost small-btn staff-out" onClick={() => signOut('Signed out. Drafts were cleared.')}>Sign out</button>
          </header>
        )}
        <div className="proto-bar" role="note">
          <span className="mono">PROTOTYPE</span> Synthetic data and a mock bank system only. Nothing here is a real customer, request or reference.
        </div>
        {remaining <= WARN_MS && (
          <div className="timeout-bar" role="alert">
            No activity for a while. You will be signed out in {Math.max(0, Math.ceil(remaining / 1000))}s and drafts will be cleared. Move the mouse or press a key to stay signed in.
          </div>
        )}
        <main className="main" id="main">{children}</main>
      </div>
    </div>
  )
}
