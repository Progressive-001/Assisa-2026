import { useCallback, useEffect, useRef, useState } from 'react'
import { linesFor, type Language } from '../language/lines'
import { useVoiceSettings } from '../voice/settings'
import { canListen, canSpeak, useVoice } from '../voice/useVoice'
import { pickSpoken, type Spoken } from './spokenChoice'

// Assisa reads each kiosk screen aloud and walks the customer through it: what the screen says, then
// its choices one by one (each lights up as she says it), then she listens for a moment so they can
// say their choice instead of tapping it. Nothing is read on the welcome (nobody may be using it).
// Only the screens' own words, never anything the customer said or typed, so the audio is kept on
// the tablet and costs almost nothing after the first time. With the sound off she says nothing
// (listening still works); if listening can't work (no microphone, refused), tapping always does.
// A slow voice is waited for: every line is said, by her own voice or, if that doesn't come, by the
// browser's (useVoice). The screen's choices can be tapped all the while.

export type ReadScreen = {
  /** Which screen this is: a new one is read from the start. None: nothing is read. */
  key?: string
  lang: Language
  /** Said first. */
  say: string[]
  /** Said one by one after it, each lit up as she says it. */
  choices?: Spoken[]
  /** Said after the choices. */
  after?: string[]
  /** Listen for one of the choices said aloud (its place on the screen), once they are read. */
  onPick?: (at: number) => void
  /** Everything was said. `spoke`: it was heard aloud (not with the sound off, or no voice just now). */
  onDone?: (spoke: boolean) => void
  /** A line has started (heard aloud): the screen can light up what it talks about ("Tap Start"). */
  onLine?: (text: string) => void
}

/** A guard only: the longest one line may go on before the reading moves past it, so a voice that
 *  starts and never ends can't hold a screen for ever. Far longer than any line takes, even on a
 *  slow connection (the voice itself gives a line that doesn't come to the browser's voice sooner). */
export const stallFor = (text: string) => 45000 + text.length * 150

export function useReadAloud(screen: ReadScreen) {
  const { speak, hush, listen, stop, prepare, listening, hearing, speaking } = useVoice()
  const { sound: soundOn } = useVoiceSettings()
  const sound = canSpeak && soundOn
  // The choice she is saying now, lit up on the screen.
  const [lit, setLit] = useState<number>()
  const latest = useRef(screen)
  latest.current = screen
  const run = useRef(0)

  /** Stop talking and listening (a tap answered, or the screen changed). */
  const quiet = useCallback(() => {
    run.current++
    setLit(undefined)
    hush()
    stop()
  }, [hush, stop])

  useEffect(() => {
    const s = latest.current
    if (!s.key) return
    const token = ++run.current
    const live = () => run.current === token
    const T = linesFor(s.lang)
    const choices = s.choices ?? []
    const many = choices.length > 1
    // "A transaction complaint, opening an account, or a debit card."
    const named = (c: Spoken, i: number) => (many && i === choices.length - 1 ? `${T.kioskOr} ${c.label}.` : `${c.label}${many ? ',' : '.'}`)
    const plain = (text: string): { text: string; lit?: number } => ({ text })
    const lines = [...s.say.map(plain), ...choices.map((c, i) => ({ text: named(c, i), lit: i })), ...(s.after ?? []).map(plain)].filter((l) => l.text)

    /** One line; true if it was heard aloud. */
    const sayOne = (text: string, onStart?: () => void) =>
      new Promise<boolean>((resolve) => {
        let started = false
        // A voice that never ends: stop it and move on (stallFor). A voice that is only slow is
        // waited for, never given up on.
        const cap = window.setTimeout(() => {
          hush()
          resolve(started)
        }, stallFor(text))
        void speak(
          [text],
          () => {
            window.clearTimeout(cap)
            resolve(started)
          },
          () => {
            started = true
            onStart?.()
          },
          { keep: true, language: s.lang },
        )
      })

    /** Listen for a choice; once more if it wasn't understood, then tapping only. */
    const listenFor = (tries: number) => {
      if (!live()) return
      listen(
        (said) => {
          if (!live()) return
          const at = pickSpoken(said, latest.current.choices ?? [])
          if (at !== undefined) return latest.current.onPick?.(at)
          if (tries >= 1) return
          void (sound ? sayOne(T.kioskNotCaught) : Promise.resolve(false)).then(() => listenFor(tries + 1))
        },
        { expect: 'general', patient: false, names: [] },
      )
    }

    void (async () => {
      let spoke = false
      if (sound) {
        // Start fetching every line at once, so they follow each other without a gap.
        lines.forEach((l) => prepare(l.text, { keep: true, language: s.lang }))
        for (const l of lines) {
          const heard = await sayOne(l.text, () => {
            setLit(l.lit)
            latest.current.onLine?.(l.text)
          })
          if (!live()) return
          // No voice at all just now (not hers, not the browser's): the screen shows it all.
          if (!heard) break
          spoke = true
        }
        setLit(undefined)
      }
      if (!live()) return
      latest.current.onDone?.(spoke)
      if (latest.current.onPick && choices.length && canListen) listenFor(0)
    })()
    return () => {
      if (live()) quiet()
    }
    // A new screen, the sound turned on or off, or another language chosen: read it again (in the
    // language chosen: she used to go on in the first one). Everything else is read live.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen.key, screen.lang, sound])

  return { lit, speaking, listening, hearing, quiet }
}
