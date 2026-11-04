import { useEffect, useState, type FormEvent } from 'react'
import { STAFF } from '../../data/workflow'
import { useStore } from '../../app/store'
import { checkStaffPass, setStaffPass } from '../../features/guest/guest'
import ThemeToggle from '../atoms/ThemeToggle'

// Mock sign-in. A pilot uses the bank's approved staff sign-in (PRD v1.2 §8 start, §11).
// On a public test deployment, a shared staff passcode comes first, so nobody else can use the
// paid voice and AI services through the staff console.
export default function LoginScreen() {
  const { signIn, notice } = useStore()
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
    <main className="login" id="main">
      <ThemeToggle className="login-theme" />
      <div className="login-card">
        <div className="logo"><span className="logo-mark">A</span>Assisa</div>
        <h1>Staff sign-in</h1>
        <p className="muted">Prototype sign-in with synthetic staff. A pilot uses your bank&apos;s approved sign-in.</p>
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
          <div className="login-list">
            {STAFF.map((staff) => (
              <button key={staff.id} type="button" className="login-user" onClick={() => signIn(staff)}>
                <b>{staff.name}</b>
                <span>{staff.role} · {staff.branch}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="muted small" role="status">Checking…</p>
        )}
        <p className="mono login-foot">PROTOTYPE · SYNTHETIC DATA · MOCK BANK</p>
      </div>
    </main>
  )
}
