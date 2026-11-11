import { linesFor, type Language } from '../../features/language/lines'
import { setVoiceSettings, useVoiceSettings } from '../../features/voice/settings'
import { canSpeak } from '../../features/voice/useVoice'

// The kiosk's sound, in the top bar of both designs: Assisa reads every screen aloud unless it is
// turned off here (a line she is already saying is finished). Each new customer starts with it on
// again (KioskScreen).

export default function KioskSound({ lang }: { lang: Language }) {
  const { sound } = useVoiceSettings()
  if (!canSpeak) return null
  const T = linesFor(lang)
  const tip = sound ? T.kioskSoundOnTip : T.kioskSoundOffTip
  return (
    <button
      type="button"
      className={`kiosk-sound${sound ? '' : ' is-off'}`}
      aria-pressed={sound}
      aria-label={sound ? T.kioskSoundOn : T.kioskSoundOff}
      title={tip}
      data-tip={tip}
      onClick={() => setVoiceSettings({ sound: !sound })}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {sound ? (
          <path fill="currentColor" d="M3 9v6h4l5 5V4L7 9H3Zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4ZM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6Z" />
        ) : (
          <path fill="currentColor" d="M3 9v6h4l5 5V4L7 9H3Zm13.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4 2.7 2.7-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4-2.7-2.7Z" />
        )}
      </svg>
      <span>{sound ? T.kioskSoundOn : T.kioskSoundOff}</span>
    </button>
  )
}
