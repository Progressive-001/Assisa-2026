import { useState } from 'react'
import { linesFor, type Language } from '../../features/language/lines'
import { setVoiceSettings, useVoiceSettings } from '../../features/voice/settings'
import { canSpeak, useVoice } from '../../features/voice/useVoice'
import VoiceSettings from '../organisms/VoiceSettings'

// The kiosk's sound, in the top bar of both designs: Assisa reads every screen aloud unless it is
// turned off here (a line she is already saying is finished). Each new customer starts with it on
// again (KioskScreen).

export default function KioskSound({ lang }: { lang: Language }) {
  const { sound } = useVoiceSettings()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const voice = useVoice()
  const T = linesFor(lang)
  const tip = sound ? T.kioskSoundOnTip : T.kioskSoundOffTip
  return (
    <>
      <div className="kiosk-voice-controls">
        <button
          type="button"
          className="kiosk-sound kiosk-settings-button"
          aria-expanded={settingsOpen}
          aria-haspopup="dialog"
          aria-label="Voice settings"
          title="Voice settings"
          data-tip="Voice settings"
          onClick={() => setSettingsOpen((open) => !open)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="currentColor" d="M19.4 13a7.7 7.7 0 0 0 0-2l2-1.5-2-3.4-2.4 1a7.3 7.3 0 0 0-1.7-1L15 3h-4l-.4 3.1a7.3 7.3 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.5a7.7 7.7 0 0 0 0 2l-2 1.5 2 3.4 2.4-1a7.3 7.3 0 0 0 1.7 1L11 21h4l.4-3.1a7.3 7.3 0 0 0 1.7-1l2.4 1 2-3.4-2.1-1.5ZM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z" />
          </svg>
          <span>Voice settings</span>
        </button>
        {canSpeak && (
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
        )}
      </div>
      {settingsOpen && (
        <VoiceSettings onPreview={(sample) => voice.speak([sample])} onClose={() => setSettingsOpen(false)} kiosk />
      )}
    </>
  )
}
