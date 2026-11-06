import { useRef, useState } from 'react'
import { HERO_PHOTO_BASE, HERO_PHOTO_WIDTHS, HERO_PHOTOS } from '../../data/heroPhotos'

/**
 * The hero photos: two views of one branch, stacked like prints. The front one is the branch hall;
 * the other peeks out behind it. They swap every few seconds (the progress line under each tab sets
 * the pace, and stops while the visitor hovers or focuses), or when a tab is pressed.
 * With reduced motion they only change on a press.
 *
 * Fast first paint: a tiny blurred preview sits under each photo, the photos come as AVIF or WebP
 * sized to the screen, and index.html starts fetching the first one before the page's code runs.
 *
 * Each photo also has a short video made from it, behind a play button. Nothing of the video is
 * fetched until the button is pressed; it then plays over the photo (its first frame is the photo,
 * so nothing jumps) and fades back to the photo when it ends. The photos don't swap meanwhile.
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

/** The smaller video on phones (saves their data), the sharper one elsewhere. */
const videoSrc = (key: string) => `${HERO_PHOTO_BASE}/${key}-${window.matchMedia('(max-width: 640px)').matches ? 480 : 720}.mp4`

export default function HeroPhotos() {
  const [front, setFront] = useState(0)
  // The swap animation runs only after the first change, so nothing moves while the page loads.
  const [live, setLive] = useState(false)
  // Until a photo arrives, its card shows the blurred preview with a shimmer passing over it.
  const [loaded, setLoaded] = useState<Record<string, boolean>>({})
  const done = (key: string) => setLoaded((l) => (l[key] ? l : { ...l, [key]: true }))

  // The video the visitor asked for, and whether it is on screen yet (it may still be arriving).
  const [playing, setPlaying] = useState<string>()
  const [shown, setShown] = useState(false)
  const videos = useRef<Record<string, HTMLVideoElement | null>>({})
  const shot = SHOTS[front]

  const stop = () => {
    const video = playing ? videos.current[playing] : null
    setPlaying(undefined)
    setShown(false)
    if (!video) return
    video.pause()
    // Back to the start once it has faded out, ready for the next press.
    window.setTimeout(() => { video.currentTime = 0 }, 600)
  }
  const play = () => {
    const video = videos.current[shot.key]
    if (!video) return
    setPlaying(shot.key)
    setShown(false)
    video.currentTime = 0
    video.play().catch(() => stop()) // Blocked (e.g. low-power mode): the photo stays.
  }

  const show = (i: number) => {
    if (i === front) return
    stop()
    setLive(true)
    setFront(i)
  }
  const next = () => show((front + 1) % SHOTS.length)

  return (
    <figure className={playing ? 'hp is-playing' : 'hp'} aria-label="Assisa in a bank branch, from both sides of the desk">
      <div className={live ? 'hp-stack is-live' : 'hp-stack'}>
        {SHOTS.map((s, i) => (
          <div
            key={s.key}
            className="hp-card"
            data-pos={i === front ? 'front' : 'back'}
            data-loaded={!!loaded[s.key]}
            data-video={shown && playing === s.key ? 'on' : 'off'}
            aria-hidden={i !== front}
            style={{ backgroundImage: `url(${HERO_PHOTOS[s.key].preview})` }}
          >
            <picture>
              <source type="image/avif" srcSet={srcSet(s.key, 'avif')} sizes={HERO_PHOTO_SIZES} />
              <source type="image/webp" srcSet={srcSet(s.key, 'webp')} sizes={HERO_PHOTO_SIZES} />
              <img
                src={`${HERO_PHOTO_BASE}/${s.key}-1024.webp`}
                alt={s.alt}
                width={1536}
                height={1024}
                loading="eager"
                decoding="async"
                fetchPriority={i === 0 ? 'high' : 'low'}
                ref={(img) => { if (img?.complete && img.naturalWidth) done(s.key) }}
                onLoad={() => done(s.key)}
                onError={() => done(s.key)}
              />
            </picture>
            {/* preload="none": nothing is fetched until play is pressed. */}
            <video
              ref={(v) => {
                videos.current[s.key] = v
                if (v) v.muted = true
              }}
              src={videoSrc(s.key)}
              muted
              playsInline
              preload="none"
              disablePictureInPicture
              disableRemotePlayback
              tabIndex={-1}
              aria-hidden="true"
              onPlaying={() => { if (playing === s.key) setShown(true) }}
              onEnded={stop}
            />
            <span className="hp-shine" aria-hidden="true" />
          </div>
        ))}
        <span className="hp-chip"><i />Illustrative scene</span>
        {shown ? (
          <button type="button" className="hp-stop" onClick={stop} aria-label="Stop the video">
            <i aria-hidden="true" />Stop
          </button>
        ) : (
          <button
            type="button"
            className="hp-play"
            data-state={playing ? 'loading' : 'idle'}
            onClick={playing ? stop : play}
            aria-label={playing ? 'Loading the video. Press to cancel' : `Play the video: ${shot.title}`}
          >
            {/* Rings ripple out from the button, like a wave, to invite a press. */}
            {!playing && <span className="hp-wave" aria-hidden="true"><i /><i /><i /></span>}
            {/* The triangle's centre of mass sits at the circle's centre (x 12), so it looks centred. */}
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.6-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>
          </button>
        )}
      </div>

      <div className="hp-tabs">
        {SHOTS.map((s, i) => (
          <button key={s.key} type="button" className="hp-tab" aria-pressed={i === front} onClick={() => show(i)}>
            <span className="hp-n">0{i + 1}</span>
            <b>{s.title}</b>
            <span className="hp-line">{s.line}</span>
            <span className="hp-track">{i === front && <span key={front} className="hp-fill" onAnimationEnd={next} />}</span>
          </button>
        ))}
      </div>
    </figure>
  )
}
