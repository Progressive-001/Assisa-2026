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
            <div className="kicker">Assisted-service infrastructure · For every institution</div>
            <h1>People shouldn’t need to fill a form to <em>get help</em> from an institution.</h1>
            <p className="lede">
              The customer explains what they need in their own words, by voice, text, or with staff help. Assista turns
              it into the institution’s structured request, the customer confirms it, and it enters the existing workflow.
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
            <p className="hero-note">Assista is a working name. This page proposes a controlled pilot, it is not a claim of a live, certified product.</p>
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
