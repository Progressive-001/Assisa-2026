// The strip under the demo's stage: what this is, and the three controls under the visitor's hand.
// It is a file of its own so the placeholder that holds the demo's place (DemoSection) can reserve
// exactly this strip's height before the demo's code has arrived.

/** The two controls under the stage, drawn in the site's own line weight (not the demo's). */
const icon = { viewBox: '0 0 24 24', width: 15, height: 15, 'aria-hidden': true } as const
const PauseIcon = () => (
  <svg {...icon} fill="currentColor">
    <rect x="7" y="5" width="3.4" height="14" rx="1.1" />
    <rect x="13.6" y="5" width="3.4" height="14" rx="1.1" />
  </svg>
)
const PlayIcon = () => (
  <svg {...icon} fill="currentColor">
    <path d="M8.4 5.6a1 1 0 0 1 1.53-.85l8.1 5.4a1 1 0 0 1 0 1.7l-8.1 5.4a1 1 0 0 1-1.53-.85Z" />
  </svg>
)
const SoundOnIcon = () => (
  <svg {...icon} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 5.5 6.8 9H4.5v6h2.3L11 18.5Z" fill="currentColor" stroke="none" />
    <path d="M15 9.2a3.6 3.6 0 0 1 0 5.6M17.6 6.6a7.2 7.2 0 0 1 0 10.8" />
  </svg>
)
const ExpandIcon = () => (
  <svg {...icon} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9.5 4.5H4.5v5M14.5 19.5h5v-5M4.9 4.9l4.6 4.6M19.1 19.1l-4.6-4.6" />
  </svg>
)
const CollapseIcon = () => (
  <svg {...icon} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 4.5v5.5H4.5M14 19.5V14h5.5M4.9 4.9 9.5 9.5M19.1 19.1 14.5 14.5" />
  </svg>
)
const SoundOffIcon = () => (
  <svg {...icon} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 5.5 6.8 9H4.5v6h2.3L11 18.5Z" fill="currentColor" stroke="none" />
    <path d="m15.2 9.6 4.6 4.8M19.8 9.6l-4.6 4.8" />
  </svg>
)

/** The frame's own bar: what this is, pause, sound, and the way back to the page. */
export default function StageBar({
  full,
  onFull,
  paused,
  onPause,
  sound,
  onSound,
}: {
  full: boolean
  onFull: () => void
  paused: boolean
  onPause: () => void
  sound: boolean
  onSound: () => void
}) {
  return (
    <div className="kiosk-stage-bar">
      <p className="kiosk-stage-note">Sandbox Bank · transaction complaint + account-opening forms</p>
      <div className="kiosk-stage-controls">
        <button type="button" className="kiosk-ctl" onClick={onSound} aria-pressed={sound} title={sound ? 'Turn the sound off' : 'Turn the sound on'}>
          {sound ? <SoundOnIcon /> : <SoundOffIcon />}
          <span>{sound ? 'Sound on' : 'Sound off'}</span>
        </button>
        <button type="button" className="kiosk-ctl" onClick={onPause} aria-pressed={paused}>
          {paused ? <PlayIcon /> : <PauseIcon />}
          <span>{paused ? 'Play' : 'Pause'}</span>
        </button>
        <button type="button" className="kiosk-ctl kiosk-ctl-full" onClick={onFull} aria-pressed={full} title={full ? 'Back to the page (Esc)' : 'Watch it full screen'}>
          {full ? <CollapseIcon /> : <ExpandIcon />}
          <span>{full ? 'Close' : 'Full screen'}</span>
        </button>
      </div>
    </div>
  )
}
