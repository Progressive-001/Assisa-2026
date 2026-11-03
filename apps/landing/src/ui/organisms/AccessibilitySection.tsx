import type { CSSProperties } from 'react'
import useInView from '../../lib/hooks/useInView'
import SectionHead from '../molecules/SectionHead'
import useSpotlight from '../../lib/hooks/useSpotlight'

const SVG = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const }

// Each icon has small animated parts (waves, keys, ripple, nod); see the "input icon animations" styles.
const INPUTS = [
  {
    name: 'Voice',
    icon: (
      <svg viewBox="-2 0 28 24" {...SVG}>
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
        <path className="ic-wave w1" d="M4 4.5q-2 3 0 6M20 4.5q2 3 0 6" />
        <path className="ic-wave w2" d="M1.5 3q-3 4.5 0 9M22.5 3q3 4.5 0 9" />
      </svg>
    ),
  },
  {
    name: 'Text',
    icon: (
      <svg viewBox="0 0 24 24" {...SVG}>
        <rect x="3" y="6" width="18" height="12" rx="2.5" />
        <path className="ic-key k1" d="M7 10h.01" />
        <path className="ic-key k2" d="M11 10h.01" />
        <path className="ic-key k3" d="M15 10h.01" />
        <path className="ic-space" d="M8 14h8" />
      </svg>
    ),
  },
  {
    name: 'Touch',
    icon: (
      <svg viewBox="0 0 24 24" {...SVG}>
        <circle className="ic-ripple" cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="7.5" opacity=".35" />
        <circle className="ic-tap" cx="12" cy="12" r="3" />
      </svg>
    ),
  },
  {
    name: 'Staff help',
    icon: (
      <svg viewBox="0 0 24 24" {...SVG}>
        <circle className="ic-halo" cx="12" cy="8" r="6" />
        <circle className="ic-head" cx="12" cy="8" r="3.5" />
        <path d="M5 20a7 7 0 0 1 14 0" />
      </svg>
    ),
  },
]

const LANGUAGES = [
  { name: 'English', status: 'First language', ready: true },
  { name: 'Nigerian Pidgin', status: 'Planned', ready: false },
  { name: 'Yorùbá', status: 'Planned', ready: false },
  { name: 'Hausa', status: 'Planned', ready: false },
  { name: 'Igbo', status: 'Planned', ready: false },
]

/** Bar heights for the sound wave: a natural-looking phrase, louder in the middle of words. */
const WAVE = [18, 34, 52, 28, 64, 80, 46, 72, 38, 58, 88, 62, 30, 50, 76, 44, 22, 40, 66, 54, 32, 60, 84, 48, 26, 42, 70, 36, 20, 30, 24, 16]

/** Assisa listening: the customer's words come in as a sound wave, then as text. Still with reduced motion. */
function VoiceWave() {
  return (
    <div className="voice-wave" aria-hidden="true">
      <span className="vw-chip"><i />Listening · English</span>
      <div className="vw-track">
        <div className="vw-bars">
          {WAVE.map((h, i) => (
            <span key={i} style={{ '--h': `${h}%`, '--i': i } as CSSProperties} />
          ))}
        </div>
        <span className="vw-mic">
          <svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>
        </span>
        <div className="vw-bars is-next">
          {WAVE.slice(0, 16).map((h, i) => (
            <span key={i} style={{ '--h': `${Math.round(h * 0.5)}%`, '--i': i } as CSSProperties} />
          ))}
        </div>
      </div>
      <p className="vw-said">“I sent twelve thousand five hundred naira to my sister…”</p>
    </div>
  )
}

export default function AccessibilitySection() {
  const [inputsRef, playing] = useInView<HTMLDivElement>()
  const { ref: spotRef, cardProps } = useSpotlight(2)

  return (
    <section id="access">
      <div className="wrap">
        <SectionHead
          title="Works for every customer."
          lede="Voice, text, touch or staff help: the customer chooses. Designed with older customers, low literacy and disability in mind, and tested with them before any pilot."
        />

        <div ref={spotRef} className="modes spot" role="group" aria-label="Accessibility and language support">
          <article className="mode mode-dark" {...cardProps(0)}>
            <div className="pc-label">Designed with the people forms exclude</div>
            <h3>Every customer chooses how to take part</h3>
            <VoiceWave />
            <div ref={inputsRef} className={`inputs${playing ? ' is-playing' : ''}`} aria-hidden="true">
              {INPUTS.map((input, index) => (
                <div className="input-tile" key={input.name} style={{ '--i': index } as CSSProperties}>
                  {input.icon}
                  <span>{input.name}</span>
                </div>
              ))}
            </div>
            <p className="mode-p mode-foot">The customer can switch mid-way, and declining technology is never penalised. The institution’s normal route always remains.</p>
          </article>

          <article className="mode mode-dark" {...cardProps(1)}>
            <div className="pc-label">Languages, honestly staged</div>
            <h3>A language goes live only once it is proven</h3>
            <ul className="langs">
              {LANGUAGES.map((lang) => (
                <li key={lang.name}>
                  <span>{lang.name}</span>
                  <span className={`lang-status${lang.ready ? ' is-ready' : ''}`}>{lang.status}</span>
                </li>
              ))}
            </ul>
            <p className="mode-p">English comes first, and is validated in the pilot. Each other language goes live only after native speakers test it: listening, names, numbers, dates and understanding.</p>
            <blockquote className="mode-quote">We won’t advertise a language we haven’t proven. A misunderstood amount or date is worse than no voice at all.</blockquote>
          </article>
        </div>
      </div>
    </section>
  )
}
