import ArrowIcon from '../atoms/ArrowIcon'
import { TRY_DEMO_URL } from '../../app/config'
import HeroPhotos from './HeroPhotos'

export default function HeroSection() {
  return (
    <div className="hero" id="top">
      <div className="wrap">
        <div className="hero-grid">
          <div>
            <div className="kicker">Forms made easy, by voice or text</div>
            <h1>Customers say what they need. <em>Assisa fills the&nbsp;form.</em></h1>
            <p className="lede">By voice, text or with staff help. The customer confirms, and your team takes it from there.</p>
            <div className="hero-actions">
              <a className="btn btn-primary" href={TRY_DEMO_URL}>Try the demo <ArrowIcon /></a>
              <a className="btn btn-ghost" href="#demo">Watch it work</a>
            </div>
            <div className="trust-row" aria-label="Key assurances">
              <span className="chip"><span className="dot" />Customer confirms first</span>
              <span className="chip"><span className="dot" />Works with your systems</span>
              <span className="chip"><span className="dot" />Never asks for a PIN</span>
            </div>
            <p className="hero-note">Assisa is preparing its first pilot.</p>
          </div>

          <HeroPhotos />
        </div>
      </div>
    </div>
  )
}
