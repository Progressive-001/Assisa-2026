import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { STAFF } from '../../data/workflow'
import { useStore } from '../../app/store'
import { checkStaffPass, setStaffPass } from '../../features/guest/guest'
import { IDLE_MS } from '../../features/staff/access'
import { fetchMe, reconnectDelay, signInWithPassword, type SignInMode } from '../../features/staff/staffApi'
import ThemeToggle from '../atoms/ThemeToggle'

// Staff sign-in. With staff accounts on the server (a pilot): work email and password, for the
// bank's own email domains (server/staffAuth.ts). Without them (a laptop, the demo deployment): the
// demo sign-in with synthetic staff, clearly labelled, behind the shared passcode when one is set.
// Later the bank's own single sign-in replaces both (PRD v1.2 §8, §11).

const minutes = Math.round(IDLE_MS / 60_000)

export default function LoginScreen() {
  const { signIn, notice } = useStore()
  const [mode, setMode] = useState<SignInMode | null>(null)

  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    let timer = 0
    let tries = 0
    const check = () =>
      void fetchMe().then((me) => {
        if (!live) return
        // The server can't check the sign-in just now: this is not "signed out". Say so calmly and ask
        // again, with a longer pause each time.
        if (me.mode === 'unavailable') {
          setMode(me)
          timer = window.setTimeout(check, reconnectDelay(tries))
          tries += 1
          return
        }
        // A session that is still open (a reload): straight back in.
        if (me.mode === 'accounts' && me.staff) signIn(me.staff)
        else setMode(me)
      })
    check()
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [signIn, attempt])

  return (
    <main className="login" id="main">
      <ThemeToggle className="login-theme" />
      <div className="login-card">
        <div className="logo"><span className="logo-mark">A</span>Assisa</div>
        {mode === null && (
          <p className="login-checking muted" role="status">
            <span className="login-spinner" aria-hidden="true" />
            Checking your sign-in…
          </p>
        )}
        {mode?.mode === 'accounts' && <AccountSignIn ready={mode.ready} notice={notice} />}
        {mode?.mode === 'demo' && <DemoSignIn notice={notice} />}
        {mode?.mode === 'unavailable' && (
          <>
            <h1>Staff sign-in</h1>
            <p className="login-checking muted" role="status">
              <span className="login-spinner" aria-hidden="true" />
              Reconnecting… Assisa can’t check your sign-in right now. This page will try again by itself.
            </p>
          </>
        )}
        {mode?.mode === 'offline' && (
          <>
            <h1>Staff sign-in</h1>
            <p className="login-alert" role="alert">Can’t reach Assisa right now. Check the connection, then try again.</p>
            <button type="button" className="secondary login-retry" onClick={() => {
                setMode(null)
                setAttempt((n) => n + 1)
              }}>Try again</button>
          </>
        )}
      </div>
    </main>
  )
}

/** Email and password, for staff with an account from their bank. */
function AccountSignIn({ ready, notice }: { ready: boolean; notice: string | null }) {
  const { signIn } = useStore()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [caps, setCaps] = useState(false)
  const passwordRef = useRef<HTMLInputElement>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!email.trim() || !password) {
      setError('Please enter your work email and password.')
      return
    }
    setBusy(true)
    setError(null)
    const result = await signInWithPassword(email.trim(), password)
    if (result.ok) return signIn(result.staff)
    setBusy(false)
    setPassword('')
    setError(result.error)
    passwordRef.current?.focus()
  }
  const capsCheck = (e: KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState('CapsLock'))

  return (
    <>
      <h1>Staff sign-in</h1>
      <p className="login-lead">For bank staff. Your bank gives you your sign-in.</p>
      {notice && <p className="login-notice" role="status">{notice}</p>}
      {!ready && (
        <p className="login-alert" role="alert">Staff sign-in isn’t ready on this server yet. Please tell the Assisa team.</p>
      )}
      <form className="login-form" onSubmit={(e) => void submit(e)} aria-busy={busy} noValidate>
        <div className="login-field">
          <label htmlFor="staff-email">Work email</label>
          <input
            id="staff-email"
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="name@yourbank.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
              setError(null)
            }}
            readOnly={busy}
            disabled={!ready}
            aria-invalid={!!error}
            aria-describedby={error ? 'staff-signin-error' : undefined}
            autoFocus
          />
        </div>
        <div className="login-field">
          <label htmlFor="staff-password">Password</label>
          <div className="login-password">
            <input
              ref={passwordRef}
              id="staff-password"
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setError(null)
              }}
              onKeyDown={capsCheck}
              onKeyUp={capsCheck}
              readOnly={busy}
              disabled={!ready}
              aria-invalid={!!error}
              aria-describedby={[error ? 'staff-signin-error' : '', caps ? 'staff-caps' : ''].filter(Boolean).join(' ') || undefined}
            />
            <button
              type="button"
              className="login-show"
              onClick={() => setShow((s) => !s)}
              aria-pressed={show}
              aria-label={show ? 'Hide password' : 'Show password'}
              disabled={!ready}
            >
              <EyeIcon open={!show} />
              <span>{show ? 'Hide' : 'Show'}</span>
            </button>
          </div>
          {caps && <p id="staff-caps" className="login-hint">Caps Lock is on.</p>}
        </div>
        {error && (
          <p id="staff-signin-error" className="login-alert" role="alert">{error}</p>
        )}
        <button type="submit" className="primary login-submit" disabled={busy || !ready}>
          {busy ? (
            <>
              <span className="login-spinner" aria-hidden="true" />
              Signing in…
            </>
          ) : (
            'Sign in'
          )}
        </button>
      </form>
      <ul className="login-facts">
        <li>Signs you out after {minutes} minutes without activity, and clears drafts.</li>
        <li>Forgot your password, or moved branch? Your bank’s pilot lead can change it.</li>
      </ul>
    </>
  )
}

/** No staff accounts on this server: the demo sign-in, with synthetic staff. */
function DemoSignIn({ notice }: { notice: string | null }) {
  const { signIn } = useStore()
  const [gate, setGate] = useState<'checking' | 'ask' | 'open'>('checking')
  const [pass, setPass] = useState('')
  const [wrong, setWrong] = useState(false)

  useEffect(() => {
    let live = true
    void checkStaffPass().then((s) => live && setGate(s.required && !s.ok ? 'ask' : 'open'))
    return () => {
      live = false
    }
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setStaffPass(pass.trim())
    const s = await checkStaffPass()
    if (s.ok) setGate('open')
    else {
      setStaffPass('')
      setWrong(true)
    }
  }
  return (
    <>
      <h1 className="login-title">
        Staff sign-in <span className="login-badge">Demo</span>
      </h1>
      <p className="login-lead">This server has no staff accounts yet, so it opens the demo console: synthetic staff, synthetic customers and a mock bank.</p>
      {notice && <p className="login-notice" role="status">{notice}</p>}
      {gate === 'ask' ? (
        <form className="login-pass" onSubmit={(e) => void submit(e)}>
          <label htmlFor="staff-pass">Staff passcode</label>
          <input
            id="staff-pass"
            type="password"
            autoComplete="current-password"
            value={pass}
            onChange={(e) => {
              setPass(e.target.value)
              setWrong(false)
            }}
            aria-invalid={wrong}
            aria-describedby={wrong ? 'staff-pass-error' : undefined}
            autoFocus
          />
          {wrong && <p id="staff-pass-error" className="login-error" role="alert">That passcode isn’t right. Please try again.</p>}
          <button type="submit" className="primary" disabled={!pass.trim()}>Continue</button>
        </form>
      ) : gate === 'open' ? (
        <div className="login-list" role="group" aria-label="Demo staff">
          <p className="login-list-head">Continue as demo staff</p>
          {STAFF.map((staff) => (
            <button key={staff.id} type="button" className="login-user" onClick={() => signIn(staff)}>
              <b>{staff.name}</b>
              <span>{staff.role} · {staff.branch}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="login-checking muted" role="status">
          <span className="login-spinner" aria-hidden="true" />
          Checking…
        </p>
      )}
      <p className="mono login-foot">DEMO · SYNTHETIC DATA · MOCK BANK</p>
    </>
  )
}

function EyeIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {!open && <path d="M4 4l16 16" />}
    </svg>
  )
}
