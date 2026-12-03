import ArrowIcon from '../atoms/ArrowIcon'
import { TRY_DEMO_URL } from '../../app/config'
import HeroPhotos from './HeroPhotos'

export default function HeroSection() {
  return (
    <div className="hero" id="top">
      <div className="wrap">
        <div className="hero-grid">
          <div>
            <div className="kicker">Assisa makes forms easy</div>
            <h1>Customers say what they need. <em>Assisa&nbsp;Agent fills the&nbsp;form.</em></h1>
            <p className="lede">Our first product, built for bank branches. Customers speak or type, then confirm the form. Your staff review it.</p>
            <div className="hero-actions">
              <a className="btn btn-primary" href={TRY_DEMO_URL}>Try the demo <ArrowIcon /></a>
              <a className="btn btn-ghost" href="#demo">Watch it work</a>
            </div>
            <div className="trust-row" aria-label="Key assurances">
              <span className="chip"><span className="dot" />Customer confirms first</span>
              <span className="chip"><span className="dot" />Your process stays yours</span>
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
