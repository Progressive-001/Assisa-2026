import GuestAvatar from '../atoms/GuestAvatar'

// The kiosk's welcome, beside Assisa's hello: what happens here, without a word of explanation. A
// customer says an answer (the dark bubble), and it is written in its box on the bank's paper form
// (blue ink), one after another, until the form is ready. A picture only: made-up details, hidden
// from screen readers, and still (already filled in) when motion is reduced.

const SAID = ['Kehinde Ogundeyi', '0803 123 4567', '12 March 1990', 'Savings']

export default function KioskWelcomeArt() {
  return (
    <div className="kw-art" aria-hidden="true">
      <div className="kw-sheet" />
      <div className="kw-paper">
        <div className="kw-head">
          <i className="kw-logo" />
          <span className="kw-title">
            <b />
            <em />
          </span>
          <span className="kw-ready">
            <svg viewBox="0 0 24 24">
              <path d="M6 12.5 10.2 16.5 18 8.5" />
            </svg>
          </span>
        </div>
        <div className="kw-field">
          <span className="kw-label">Full name</span>
          <span className="kw-box">
            <span className="kw-ink kw-i1">Kehinde Ogundeyi</span>
          </span>
        </div>
        <div className="kw-two">
          <div className="kw-field">
            <span className="kw-label">Phone number</span>
            <span className="kw-box">
              <span className="kw-ink kw-i2">0803 123 4567</span>
            </span>
          </div>
          <div className="kw-field">
            <span className="kw-label">Date of birth</span>
            <span className="kw-box">
              <span className="kw-ink kw-i3">12/03/1990</span>
            </span>
          </div>
        </div>
        <div className="kw-field">
          <span className="kw-label">Type of account</span>
          <span className="kw-ticks">
            <span className="kw-tick">
              <i>
                <b className="kw-i4">✓</b>
              </i>
              Savings
            </span>
            <span className="kw-tick">
              <i />
              Current
            </span>
          </span>
        </div>
        <div className="kw-lines">
          <i />
          <i />
          <i />
        </div>
      </div>
      {/* What the customer says, one answer at a time. */}
      <div className="kw-said">
        <span className="kw-you">
          <GuestAvatar size={34} />
        </span>
        <span className="kw-words">
          {SAID.map((s, i) => (
            <span key={s} className={`kw-b kw-b${i + 1}`}>
              {s}
            </span>
          ))}
        </span>
      </div>
      {/* Assisa, writing it in. */}
      <div className="kw-assisa">
        <span className="kw-a">A</span>
        <span className="kw-bars">
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
      </div>
    </div>
  )
}
