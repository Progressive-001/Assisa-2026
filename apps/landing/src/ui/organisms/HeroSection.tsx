import { useRef } from 'react'
import ArrowIcon from '../atoms/ArrowIcon'
import { TRY_DEMO_URL } from '../../app/config'
import HeroPhotos, { type HeroPhotosHandle } from './HeroPhotos'

export default function HeroSection() {
  const photos = useRef<HeroPhotosHandle>(null)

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
            {/* A voice line and the story's last words: pressing it plays “One Monday” beside it. */}
            <button type="button" className="hero-say" onClick={() => photos.current?.playFilm()} aria-label="Play “One Monday”: a 19-second story, with sound">
              <span className="hero-say-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>
              <span className="hero-say-words">You talk. <em>We take it down.</em></span>
              <span className="hero-say-meta">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.6-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>
                <span className="hero-say-long">Watch · 19 seconds</span>
                <span className="hero-say-short">19 s</span>
              </span>
            </button>
            <div className="trust-row" aria-label="Key assurances">
              <span className="chip"><span className="dot" />Customer confirms first</span>
              <span className="chip"><span className="dot" />Works with your systems</span>
              <span className="chip"><span className="dot" />Never asks for a PIN</span>
            </div>
            <p className="hero-note">Assisa is preparing its first pilot.</p>
          </div>

          <HeroPhotos ref={photos} />
        </div>
      </div>
    </div>
  )
}
