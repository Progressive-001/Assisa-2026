export default function StaffDashboardScreen() {
  return (
    <div className="shell">
      <aside className="side">
        <div className="logo"><span className="logo-mark">A</span>Assista</div>
        <nav aria-label="Staff">
          <a className="active" href="#">Dashboard</a>
          <a href="#">New assisted request</a>
          <a href="#">Requests</a>
          <a href="#">Branch reports</a>
          <a href="#">Settings</a>
        </nav>
        <p className="side-note mono">SCAFFOLD · BUILD STEP 3</p>
      </aside>

      <main className="main">
        <header className="top">
          <div>
            <p className="mono lime">STAFF APP: SCAFFOLD ONLY</p>
            <h1>Good morning, A. Johnson.</h1>
            <p className="muted">Ikoyi Branch · Complaint intake prototype will be built here in step 3.</p>
          </div>
          <button className="primary" type="button" disabled title="Enabled when the staff-app prototype is built">
            + New assisted request
          </button>
        </header>

        <section className="cards" aria-label="Placeholder summary">
          <article className="card"><span className="mono">TODAY</span><strong>Not available</strong><p>Requests will appear here with synthetic data.</p></article>
          <article className="card"><span className="mono">PENDING BANK</span><strong>Not available</strong><p>Only mock acknowledgements in the prototype.</p></article>
          <article className="card"><span className="mono">NEEDS CONFIRMATION</span><strong>Not available</strong><p>Submit stays locked until customer confirmation.</p></article>
        </section>

        <section className="panel">
          <h2>Build step 3 will add</h2>
          <ul>
            <li>Staff login and branch-scoped dashboard (mock auth)</li>
            <li>Notice/choice, identity gate mock, and secure-handoff mock, no BVN/NIN in AI</li>
            <li>Voice/text/touch intake with extraction, confidence flags and corrections</li>
            <li>Customer read-back, explicit confirmation, and honest submission states</li>
            <li>Synthetic data + mock bank adapter only, never a PIN, OTP, or invented bank reference</li>
          </ul>
          <p className="muted">Stack: React + TypeScript (Vite), shared <span className="mono">@assista/design-system</span> tokens, REST API in the separate backend repo.</p>
        </section>
      </main>
    </div>
  )
}
