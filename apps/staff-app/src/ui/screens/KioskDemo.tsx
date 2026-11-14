import { useCallback, useState } from 'react'
import { exitUrl } from '../../features/guest/site'
import { setVoiceSettings } from '../../features/voice/settings'
import DemoOnboarding from './DemoOnboarding'
import KioskB from './KioskB'

// "Try the demo" (…/try): the branch kiosk, Design B, in demo mode. No staff sign-in and no "Start
// the kiosk": it opens on the welcome, as a visitor at the branch would see it. Each visit gets a
// fresh screen (start over, or walking away, clears it), and "Get started with Assisa" leads to a
// short onboarding.
export default function KioskDemo() {
  const [visit, setVisit] = useState(0)
  const [stage, setStage] = useState<'kiosk' | 'onboarding' | 'thanks'>('kiosk')
  const [played, setPlayed] = useState<string>()
  const next = useCallback(() => {
    setVisit((n) => n + 1)
    setVoiceSettings({ sound: true })
  }, [])
  if (stage !== 'kiosk') return <DemoOnboarding stage={stage} played={played} onDone={() => setStage('thanks')} />
  return (
    <KioskB
      key={visit}
      demo={{
        onGetStarted: (title) => {
          setPlayed(title)
          setStage('onboarding')
        },
      }}
      onNext={next}
      onLeave={() => window.location.assign(exitUrl())}
    />
  )
}
