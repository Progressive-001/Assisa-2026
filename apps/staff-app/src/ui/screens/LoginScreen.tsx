import { STAFF } from '../../data/workflow'
import { useStore } from '../../app/store'
import ThemeToggle from '../atoms/ThemeToggle'

// Mock sign-in. A pilot uses the bank's approved staff sign-in (PRD v1.2 §8 start, §11).
export default function LoginScreen() {
  const { signIn, notice } = useStore()
  return (
    <main className="login" id="main">
      <ThemeToggle className="login-theme" />
      <div className="login-card">
        <div className="logo"><span className="logo-mark">A</span>Assisa</div>
        <h1>Staff sign-in</h1>
        <p className="muted">Prototype sign-in with synthetic staff. A pilot uses your bank&apos;s approved sign-in.</p>
        {notice && <p className="login-notice" role="status">{notice}</p>}
        <div className="login-list">
          {STAFF.map((staff) => (
            <button key={staff.id} type="button" className="login-user" onClick={() => signIn(staff)}>
              <b>{staff.name}</b>
              <span>{staff.role} · {staff.branch}</span>
            </button>
          ))}
        </div>
        <p className="mono login-foot">PROTOTYPE · SYNTHETIC DATA · MOCK BANK</p>
      </div>
    </main>
  )
}
