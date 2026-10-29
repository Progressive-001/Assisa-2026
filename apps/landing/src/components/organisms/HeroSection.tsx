import ArrowIcon from '../atoms/ArrowIcon'
import HeroDemo from './HeroDemo'

type HeroSectionProps = {
  showToast: (message: string) => void
}

export default function HeroSection({ showToast }: HeroSectionProps) {
  return (
    <div className="hero" id="top">
      <div className="wrap">
        <div className="hero-grid">
          <div>
            <div className="kicker">Form-free customer service · For any institution</div>
            <h1>Your customers just say what they need. <em>Assista fills the&nbsp;form.</em></h1>
            <p className="lede">
              By voice, by text, or with a staff member beside them, customers explain their request in their own words.
              Assista turns it into the exact form you require, reads it back for them to confirm, and sends it into the
              system you already use.
            </p>
            <div className="hero-actions">
              <a className="btn btn-primary" href="#pilot-contact">Book a 45-minute pilot session <ArrowIcon /></a>
              <a className="btn btn-ghost" href="#how">See how it works</a>
            </div>
            <div className="trust-row" aria-label="Key assurances">
              <span className="chip"><span className="dot" />Customer-confirmed before submission</span>
              <span className="chip"><span className="dot" />No core-system replacement</span>
              <span className="chip"><span className="dot" />Never asks for PIN or OTP</span>
            </div>
            <p className="hero-note">Assista is a working name and is now preparing its first pilot.</p>
          </div>

          <div>
            <HeroDemo showToast={showToast} />
            <p className="mock-cap">ILLUSTRATIVE PROTOTYPE SCREENS · SYNTHETIC DATA ONLY</p>
          </div>
        </div>
      </div>
    </div>
  )
}
