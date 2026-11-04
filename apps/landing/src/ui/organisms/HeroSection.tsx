import ArrowIcon from '../atoms/ArrowIcon'
import { TRY_DEMO_URL } from '../../app/config'
import BranchScene from './BranchScene'

export default function HeroSection() {
  return (
    <div className="hero" id="top">
      <div className="wrap">
        <div className="hero-grid">
          <div>
            <div className="kicker">Form-free customer service · For any institution</div>
            <h1>Your customers just say what they need. <em>Assisa fills the&nbsp;form.</em></h1>
            <p className="lede">
              By voice, by text, or with a staff member beside them, customers explain their request in their own words.
              Assisa prepares it in your required format and reads it back for confirmation. An authorised staff member
              or approved integration then takes it through your existing workflow.
            </p>
            <div className="hero-actions">
              <a className="btn btn-primary" href={TRY_DEMO_URL}>Try the demo <ArrowIcon /></a>
              <a className="btn btn-ghost" href="#demo">Watch it work</a>
            </div>
            <div className="trust-row" aria-label="Key assurances">
              <span className="chip"><span className="dot" />Customer-confirmed before submission</span>
              <span className="chip"><span className="dot" />No core-system replacement</span>
              <span className="chip"><span className="dot" />Never asks for PIN or OTP</span>
            </div>
            <p className="hero-note">Assisa is a working name and is now preparing its first pilot.</p>
          </div>

          <BranchScene />
        </div>
      </div>
    </div>
  )
}
