import { useImperativeHandle, useRef, useState, type Ref } from 'react'
import { HERO_PHOTO_BASE, HERO_PHOTO_WIDTHS, HERO_PHOTOS } from '../../data/heroPhotos'

/**
 * The hero photos: the branch hall and a short story (“One Monday”), stacked like prints. The front
 * one is the branch hall; the last one shown peeks out behind it. They swap every few seconds (the
 * progress line under each tab sets the pace, and stops while the visitor hovers or focuses), or
 * when a tab is pressed. With reduced motion they only change on a press.
 *
 * Fast first paint: a tiny blurred preview sits under each photo, the photos come as AVIF or WebP
 * sized to the screen, and index.html starts fetching the first one before the page's code runs.
 *
 * Each card has a video of its own with a narrator, so each one says something: the branch card plays
 * “In the branch too”, and the second card is the short story “One Monday” (never called “the film”
 * on the page). They have sound, so they only ever play on a press: a card's own play button, or for
 * “One Monday” the "You talk" bar beside the headline (see `playFilm`). Nothing of a video is fetched
 * until then; it fades back to the card's picture when it ends. The cards don't swap meanwhile.
 */

// Keep in step with the preload in index.html.
export const HERO_PHOTO_SIZES = '(max-width: 980px) 92vw, (min-width: 1712px) 840px, 52vw'

/** A card: its picture, and the video (file name, its title, its length) that plays over it. */
type Shot = { key: string; title: string; line: string; alt: string; film?: boolean; video: string; name: string; seconds: number }

const SHOTS: Shot[] = [
  {
    key: 'branch',
    title: 'The branch',
    line: 'The help a bank gives on the phone, now in the branch. 50 seconds, with sound.',
    alt: 'A bank branch hall: a cash counter on the left, customers waiting in rows, three Assisa stations and a form-filling counter on the right, and four service desks in front.',
    video: 'branch-story',
    name: 'In the branch too',
    seconds: 50,
  },
  {
    key: 'film',
    title: 'One Monday',
    line: 'A full hall, and one question: what if they could just say it? 19 seconds, with sound.',
    alt: 'A full bank hall on a Monday morning, from Assisa’s short story “One Monday”.',
    film: true,
    video: 'film',
    name: 'One Monday',
    seconds: 19,
  },
]
const FILM = SHOTS.findIndex((s) => s.film)

const srcSet = (key: string, type: 'avif' | 'webp') =>
  HERO_PHOTO_WIDTHS.map((w) => `${HERO_PHOTO_BASE}/${key}-${w}.${type} ${w}w`).join(', ')

/** The smaller video on phones (saves their data), the sharper one elsewhere. */
const videoSrc = (key: string) => `${HERO_PHOTO_BASE}/${key}-${window.matchMedia('(max-width: 640px)').matches ? 480 : 720}.mp4`

/** What the rest of the hero may ask of the photos. */
export type HeroPhotosHandle = { playFilm: () => void }

export default function HeroPhotos({ ref }: { ref?: Ref<HeroPhotosHandle> }) {
  const [front, setFront] = useState(0)
  // The card that was in front before this one: it is the one that peeks out behind.
  const [back, setBack] = useState(1)
  // The swap animation runs only after the first change, so nothing moves while the page loads.
  const [live, setLive] = useState(false)
  // Until a photo arrives, its card shows the blurred preview with a shimmer passing over it.
  const [loaded, setLoaded] = useState<Record<string, boolean>>({})
  const done = (key: string) => setLoaded((l) => (l[key] ? l : { ...l, [key]: true }))

  // The video the visitor asked for, and whether it is on screen yet (it may still be arriving).
  const [playing, setPlaying] = useState<string>()
  const [shown, setShown] = useState(false)
  const videos = useRef<Record<string, HTMLVideoElement | null>>({})
  const figure = useRef<HTMLElement>(null)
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
  const start = (key: string) => {
    const video = videos.current[key]
    if (!video) return
    setPlaying(key)
    setShown(false)
    video.currentTime = 0
    // Blocked (e.g. low-power mode): the photo stays.
    video.play().catch(() => {
      setPlaying(undefined)
      setShown(false)
    })
  }

  const bring = (i: number) => {
    setLive(true)
    setBack(front)
    setFront(i)
  }
  const show = (i: number) => {
    if (i === front) return
    stop()
    bring(i)
  }
  const next = () => show((front + 1) % SHOTS.length)

  /** Bring the story to the front and play it. */
  const playFilm = () => {
    figure.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    if (playing === SHOTS[FILM].key) return
    stop()
    if (front !== FILM) bring(FILM)
    start(SHOTS[FILM].key)
  }
  useImperativeHandle(ref, () => ({ playFilm }))

  return (
    <figure ref={figure} className={playing ? 'hp is-playing' : 'hp'} aria-label="Assisa in a bank branch, and a short story of one Monday morning">
      <div className={live ? 'hp-stack is-live' : 'hp-stack'}>
        {SHOTS.map((s, i) => (
          <div
            key={s.key}
            className="hp-card"
            data-pos={i === front ? 'front' : i === back ? 'back' : 'rest'}
            data-kind={s.film ? 'film' : 'photo'}
            data-loaded={!!loaded[s.key]}
            data-video={shown && playing === s.key ? 'on' : 'off'}
            aria-hidden={i !== front}
            style={s.film ? undefined : { backgroundImage: `url(${HERO_PHOTOS[s.key as keyof typeof HERO_PHOTOS].preview})` }}
          >
            {s.film ? (
              // The film's opening frame. It is never in front when the page loads, so it can wait.
              <img
                src={`${HERO_PHOTO_BASE}/film-poster.jpg`}
                alt={s.alt}
                width={1280}
                height={720}
                loading="lazy"
                decoding="async"
                ref={(img) => { if (img?.complete && img.naturalWidth) done(s.key) }}
                onLoad={() => done(s.key)}
                onError={() => done(s.key)}
              />
            ) : (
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
            )}
            {/* preload="none": nothing is fetched until play is pressed. */}
            <video
              ref={(v) => { videos.current[s.key] = v }}
              src={videoSrc(s.video)}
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
        {/* The honest label sits on the pictures; it steps aside while a video plays. */}
        {!playing && <span className="hp-chip"><i />Illustrative scene</span>}
        {shown ? (
          <button type="button" className="hp-stop" onClick={stop} aria-label={`Stop “${shot.name}”`}>
            <i aria-hidden="true" />Stop
          </button>
        ) : (
          <button
            type="button"
            className="hp-play"
            data-state={playing ? 'loading' : 'idle'}
            onClick={playing ? stop : () => start(shot.key)}
            title={`Play “${shot.name}” (${shot.seconds} seconds, with sound)`}
            aria-label={playing ? 'Loading the video. Press to cancel' : `Play “${shot.name}”: ${shot.seconds} seconds, with sound`}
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
