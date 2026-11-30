import { REFUSED_SHORT } from '../../features/voice/refusal'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { pronunciationGuide } from '../../features/language/nigerian'
import { AUDITION_LINES, average, CANDIDATES, loadScores, MEASURES, resultsTable, saveScores, type Scores } from '../../features/voice/audition'
import { useStoreValue } from '../../features/voice/modelStatus'
import { setVoiceSettings, useVoiceSettings } from '../../features/voice/settings'
import { speakable } from '../../features/voice/speakable'
import { styleFor } from '../../features/voice/instructions'
import { canUse, isResting, playSpeech, prepareSpeech, probeVoice, voiceState } from '../../features/voice/tts/cloudTts'
import { stopPlayback } from '../../features/voice/tts/player'
import { useScrollLock } from '../../lib/smoothScroll'

type Props = { onClose: () => void }
type Playing = { voice: string; line: string } | null

const name = (v: string) => v[0].toUpperCase() + v.slice(1)
const clock = () => performance.now()

// Compare OpenAI voices for Assisa: the same lines in each voice, played exactly as in a real
// conversation, with the time to first sound, and a 1-to-5 scorecard to fill in while listening.
// Nothing plays (and no credit is spent) until someone presses play.
export default function VoiceAudition({ onClose }: Props) {
  useScrollLock()
  const settings = useVoiceSettings()
  const service = useStoreValue(voiceState)
  const [playing, setPlaying] = useState<Playing>(null)
  const [firstSound, setFirstSound] = useState<Record<string, number>>({})
  const [scores, setScores] = useState<Scores>(loadScores)
  const [problem, setProblem] = useState('')
  const [copied, setCopied] = useState(false)
  /** voice → the voice that actually spoke instead (when OpenAI refused it). */
  const [standIn, setStandIn] = useState<Record<string, string>>({})
  const run = useRef(0)

  useEffect(() => {
    const runs = run
    void probeVoice()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      runs.current++
      stopPlayback()
    }
  }, [onClose])

  const stop = () => {
    run.current++
    stopPlayback()
    setPlaying(null)
  }

  const play = async (voice: string, lineIds: string[]) => {
    stop()
    const mine = run.current
    setProblem('')
    if (voiceState.get().configured === null) await probeVoice()
    if (!canUse('openai')) {
      setProblem(
        !voiceState.get().configured?.openai
          ? 'The OpenAI voice isn’t set up: add OPENAI_API_KEY to apps/staff-app/.env.local, then restart the app.'
          : `${REFUSED_SHORT[voiceState.get().refusal]} Try again in a few minutes.`,
      )
      return
    }
    for (const id of lineIds) {
      if (run.current !== mine) return
      const line = AUDITION_LINES.find((l) => l.id === id)!
      setPlaying({ voice, line: id })
      const t0 = clock()
      const clip = prepareSpeech('openai', speakable(line.text), styleFor(line.text), voice, true, pronunciationGuide(line.text, line.names ?? []))
      const result = await playSpeech(clip, () => run.current === mine, () => setFirstSound((f) => ({ ...f, [`${voice}|${id}`]: Math.round(clock() - t0) })), 15000)
      if (result === 'failed' || result === 'slow') {
        setProblem(result === 'slow' ? 'The voice took too long to start. Check the connection and try again.' : 'The voice couldn’t speak that line. Check the credit and try again.')
        break
      }
      if (clip.voiceUsed && clip.voiceUsed !== voice) {
        setStandIn((s) => ({ ...s, [voice]: clip.voiceUsed! }))
        setProblem(`OpenAI’s speech service doesn’t offer ${name(voice)}, so that line was said in ${name(clip.voiceUsed)}. (It may be a GPT-Live voice; see the note below.)`)
      }
      if (result === 'stopped') return
    }
    if (run.current === mine) setPlaying(null)
  }

  const score = (voice: string, measure: (typeof MEASURES)[number], value: number) => {
    const next = { ...scores, [voice]: { ...scores[voice], [measure]: value || undefined } }
    setScores(next)
    saveScores(next)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(resultsTable(scores))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setProblem('Couldn’t copy here. Select the scores and copy them by hand.')
    }
  }

  const inUse = settings.provider === 'openai' ? settings.openaiVoice : null
  const timing = (voice: string, id: string) => {
    const ms = firstSound[`${voice}|${id}`]
    return ms === undefined ? '' : ms < 150 ? 'saved' : `${(ms / 1000).toFixed(1)} s`
  }

  // Above everything on the page (the chat panel is sticky, which would trap it underneath).
  return createPortal(
    <div className="va-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="va" role="dialog" aria-modal="true" aria-labelledby="va-title">
        <div className="va-head">
          <div>
            <h2 id="va-title">Compare Assisa’s voices</h2>
            <p>
              The same lines in each OpenAI voice, said exactly as Assisa would say them to a customer (same profile, feeling and
              pronunciation of names). Listen with the people who’ll use it, score each voice, then choose one.
            </p>
          </div>
          <button type="button" className="vs-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <p className="va-cost">
          {service.mock
            ? 'Practice mode: a stand-in sound, no credit used.'
            : isResting('openai')
              ? REFUSED_SHORT[service.refusal]
              : 'Credit is used only when you press play: about 1 US cent for all eight lines in one voice. Each line is then kept on this laptop, so playing it again is free.'}
        </p>
        {problem && <p className="va-problem" role="alert">{problem}</p>}

        <div className="va-scroll">
          <table className="va-grid">
            <thead>
              <tr>
                <th scope="col">Line</th>
                {CANDIDATES.map((v) => (
                  <th key={v} scope="col">
                    <span className="va-voice">
                      {name(v)}
                      {v === inUse && <em>in use</em>}
                      {standIn[v] && <em className="va-standin">played in {name(standIn[v])}</em>}
                    </span>
                    <button type="button" className="va-all" onClick={() => (playing?.voice === v ? stop() : void play(v, AUDITION_LINES.map((l) => l.id)))}>
                      {playing?.voice === v ? '■ Stop' : '▶ Play all'}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {AUDITION_LINES.map((line) => (
                <tr key={line.id}>
                  <th scope="row">
                    <b>{line.label}</b>
                    <span>{line.text}</span>
                  </th>
                  {CANDIDATES.map((v) => {
                    const on = playing?.voice === v && playing.line === line.id
                    return (
                      <td key={v}>
                        <button type="button" className={`va-play${on ? ' is-on' : ''}`} aria-label={`${on ? 'Stop' : 'Play'} ${line.label} in ${name(v)}`} onClick={() => (on ? stop() : void play(v, [line.id]))}>
                          {on ? '■' : '▶'}
                        </button>
                        <small>{timing(v, line.id)}</small>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>

          <h3 className="va-sub">Scorecard <span>1 = poor, 5 = excellent</span></h3>
          <table className="va-grid va-scores">
            <thead>
              <tr>
                <th scope="col">Measurement</th>
                {CANDIDATES.map((v) => <th key={v} scope="col">{name(v)}</th>)}
              </tr>
            </thead>
            <tbody>
              {MEASURES.map((m) => (
                <tr key={m}>
                  <th scope="row">{m}</th>
                  {CANDIDATES.map((v) => (
                    <td key={v}>
                      <select aria-label={`${m}, ${name(v)}`} value={scores[v]?.[m] ?? 0} onChange={(e) => score(v, m, Number(e.target.value))}>
                        <option value={0}>–</option>
                        {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="va-avg">
                <th scope="row">Average</th>
                {CANDIDATES.map((v) => <td key={v}>{average(scores[v]) ?? '–'}</td>)}
              </tr>
              <tr>
                <th scope="row" />
                {CANDIDATES.map((v) => (
                  <td key={v}>
                    <button type="button" className="va-use" disabled={v === inUse} onClick={() => setVoiceSettings({ provider: 'openai', openaiVoice: v })}>
                      {v === inUse ? 'In use' : 'Use'}
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        <div className="va-foot">
          <p>
            Interruption handling: during a real conversation, start speaking while Assisa talks; she should stop and listen.
            <br />
            Gleam isn’t on the documented list for OpenAI’s speech service (it may be a GPT-Live voice). If OpenAI refuses it, Marin says the line and this page says so.
          </p>
          <button type="button" className="vs-preview" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy the scores'}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
