import { useState } from 'react'
import { HERO_PHOTO_BASE, HERO_PHOTO_WIDTHS, HERO_PHOTOS } from '../../data/heroPhotos'

/**
 * The hero photos: two views of one branch, stacked like prints. The front one is the branch hall;
 * the other peeks out behind it. They swap every few seconds (the progress line under each tab sets
 * the pace, and stops while the visitor hovers or focuses), or when a tab is pressed.
 * With reduced motion they only change on a press.
 *
 * Fast first paint: a tiny blurred preview sits under each photo, the photos come as AVIF or WebP
 * sized to the screen, and index.html starts fetching the first one before the page's code runs.
 */

// Keep in step with the preload in index.html.
export const HERO_PHOTO_SIZES = '(max-width: 980px) 92vw, (min-width: 1712px) 840px, 52vw'

const SHOTS = [
  {
    key: 'branch',
    title: 'The branch',
    line: 'Assisa stations sit beside the form counter. Customers choose.',
    alt: 'A bank branch hall: a cash counter on the left, customers waiting in rows, three Assisa stations and a form-filling counter on the right, and four service desks in front.',
  },
  {
    key: 'desk',
    title: 'At the desk',
    line: 'Customers read out their reference. Staff already have the details.',
    alt: 'Four customers at service desks. Three show a reference number on their phone and one hands over a paper form, while each staff member confirms the problem.',
  },
] as const

const srcSet = (key: string, type: 'avif' | 'webp') =>
  HERO_PHOTO_WIDTHS.map((w) => `${HERO_PHOTO_BASE}/${key}-${w}.${type} ${w}w`).join(', ')

export default function HeroPhotos() {
  const [front, setFront] = useState(0)
  // The swap animation runs only after the first change, so nothing moves while the page loads.
  const [live, setLive] = useState(false)
  const show = (i: number) => {
    if (i === front) return
    setLive(true)
    setFront(i)
  }
  const next = () => show((front + 1) % SHOTS.length)
  // Until a photo arrives, its card shows the blurred preview with a shimmer passing over it.
  const [loaded, setLoaded] = useState<Record<string, boolean>>({})
  const done = (key: string) => setLoaded((l) => (l[key] ? l : { ...l, [key]: true }))

  return (
    <figure className="hp" aria-label="Assisa in a bank branch, from both sides of the desk">
      <div className={live ? 'hp-stack is-live' : 'hp-stack'}>
        {SHOTS.map((shot, i) => (
          <div
            key={shot.key}
            className="hp-card"
            data-pos={i === front ? 'front' : 'back'}
            data-loaded={!!loaded[shot.key]}
            aria-hidden={i !== front}
            style={{ backgroundImage: `url(${HERO_PHOTOS[shot.key].preview})` }}
          >
            <picture>
              <source type="image/avif" srcSet={srcSet(shot.key, 'avif')} sizes={HERO_PHOTO_SIZES} />
              <source type="image/webp" srcSet={srcSet(shot.key, 'webp')} sizes={HERO_PHOTO_SIZES} />
              <img
                src={`${HERO_PHOTO_BASE}/${shot.key}-1024.webp`}
                alt={shot.alt}
                width={1536}
                height={1024}
                loading="eager"
                decoding="async"
                fetchPriority={i === 0 ? 'high' : 'low'}
                ref={(img) => { if (img?.complete && img.naturalWidth) done(shot.key) }}
                onLoad={() => done(shot.key)}
                onError={() => done(shot.key)}
              />
            </picture>
            <span className="hp-shine" aria-hidden="true" />
          </div>
        ))}
        <span className="hp-chip"><i />Illustrative scene</span>
      </div>

      <div className="hp-tabs">
        {SHOTS.map((shot, i) => (
          <button key={shot.key} type="button" className="hp-tab" aria-pressed={i === front} onClick={() => show(i)}>
            <span className="hp-n">0{i + 1}</span>
            <b>{shot.title}</b>
            <span className="hp-line">{shot.line}</span>
            <span className="hp-track">{i === front && <span key={front} className="hp-fill" onAnimationEnd={next} />}</span>
          </button>
        ))}
      </div>
    </figure>
  )
}
