import { useEffect, useRef, useState } from 'react'
import { HERO_PHOTO_BASE, HERO_PHOTO_WIDTHS, HERO_PHOTOS } from '../../data/heroPhotos'
import usePrefersReducedMotion from '../../lib/hooks/usePrefersReducedMotion'

/**
 * The hero photos: two views of one branch, stacked like prints. The front one is the branch hall;
 * the other peeks out behind it. They swap every few seconds (the progress line under each tab sets
 * the pace, and stops while the visitor hovers or focuses), or when a tab is pressed.
 * With reduced motion they only change on a press.
 *
 * Fast first paint: a tiny blurred preview sits under each photo, the photos come as AVIF or WebP
 * sized to the screen, and index.html starts fetching the first one before the page's code runs.
 *
 * Each photo also has a short video made from it. The photo always shows first; the video is fetched
 * only once the page has loaded, then fades in over the photo and plays once each time its card comes
 * to the front. Its first frame is the photo, so nothing jumps. No video with reduced motion, with
 * data saver on, or on a 2G line: the photo stays.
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

/** Whether the visitor's line can take the videos (they can ask for less data in their browser). */
function lineAllowsVideo() {
  const line = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  return !line?.saveData && !/2g/.test(line?.effectiveType ?? '')
}

export default function HeroPhotos() {
  const [front, setFront] = useState(0)
  // The swap animation runs only after the first change, so nothing moves while the page loads.
  const [live, setLive] = useState(false)
  const show = (i: number) => {
    if (i === front) return
    setLive(true)
    setFront(i)
    setPlaying(undefined) // The outgoing video fades out; the incoming one shows once it plays.
  }
  const next = () => show((front + 1) % SHOTS.length)
  // Until a photo arrives, its card shows the blurred preview with a shimmer passing over it.
  const [loaded, setLoaded] = useState<Record<string, boolean>>({})
  const done = (key: string) => setLoaded((l) => (l[key] ? l : { ...l, [key]: true }))

  // The videos: which ones to fetch, and which one is playing over its photo.
  const reduced = usePrefersReducedMotion()
  const [ready, setReady] = useState(false)
  // The front card's video is fetched first; the other once that one has arrived.
  const [fetchAll, setFetchAll] = useState(false)
  const [playing, setPlaying] = useState<string>()
  // Restarts the progress line when a video starts, so the video plays to the end before the swap.
  const [round, setRound] = useState(0)
  const videos = useRef<Record<string, HTMLVideoElement | null>>({})
  const started = useRef(false)
  const frontKey = SHOTS[front].key

  // Fetch the videos only once the page and the front photo have loaded: the photo comes first.
  useEffect(() => {
    if (ready || reduced || !loaded[frontKey] || !lineAllowsVideo()) return
    let timer = 0
    const go = () => { timer = window.setTimeout(() => setReady(true), 400) }
    if (document.readyState === 'complete') go()
    else window.addEventListener('load', go, { once: true })
    return () => {
      window.removeEventListener('load', go)
      window.clearTimeout(timer)
    }
  }, [ready, reduced, loaded, frontKey])

  const useVideo = ready && !reduced

  // The front card's video plays from the start; the other one rests, back on its first frame once
  // it has faded out.
  useEffect(() => {
    if (!useVideo) return
    started.current = false
    const timers: number[] = []
    for (const shot of SHOTS) {
      const video = videos.current[shot.key]
      if (!video) continue
      if (shot.key === frontKey) {
        video.currentTime = 0
        video.play().catch(() => {}) // Blocked (e.g. low-power mode): the photo stays.
      } else {
        video.pause()
        timers.push(window.setTimeout(() => { video.currentTime = 0 }, 600))
      }
    }
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [useVideo, frontKey])

  // The first video arrives after its card is already in front: start it then.
  const onCanPlay = (key: string) => {
    const video = videos.current[key]
    if (key === frontKey && !started.current && video?.paused && video.currentTime === 0) video.play().catch(() => {})
  }
  const onPlaying = (key: string) => {
    if (key !== frontKey || started.current) return
    started.current = true
    setPlaying(key)
    setRound((r) => r + 1)
  }
  // Once the front video has arrived, fetch the other so it is ready for its turn.
  const onArrived = () => setFetchAll(true)

  return (
    <figure className="hp" aria-label="Assisa in a bank branch, from both sides of the desk">
      <div className={live ? 'hp-stack is-live' : 'hp-stack'}>
        {SHOTS.map((shot, i) => (
          <div
            key={shot.key}
            className="hp-card"
            data-pos={i === front ? 'front' : 'back'}
            data-loaded={!!loaded[shot.key]}
            data-video={useVideo && i === front && playing === shot.key ? 'on' : 'off'}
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
            {useVideo && (fetchAll || i === front) && (
              <video
                ref={(v) => {
                  videos.current[shot.key] = v
                  if (v) v.muted = true
                }}
                src={videoSrc(shot.key)}
                muted
                playsInline
                preload="auto"
                disablePictureInPicture
                disableRemotePlayback
                tabIndex={-1}
                aria-hidden="true"
                onCanPlay={() => onCanPlay(shot.key)}
                onPlaying={() => onPlaying(shot.key)}
                onCanPlayThrough={shot.key === frontKey ? onArrived : undefined}
              />
            )}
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
            <span className="hp-track">{i === front && <span key={`${front}-${round}`} className="hp-fill" onAnimationEnd={next} />}</span>
          </button>
        ))}
      </div>
    </figure>
  )
}
