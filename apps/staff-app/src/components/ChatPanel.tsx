import { useEffect, useRef, useState, type FormEvent } from 'react'
import { fieldDef, WORKFLOW } from '../data/workflow'
import { canListen, canSpeak, useVoice, useVoiceList } from '../hooks/useVoice'
import { awaitingCustomer, quickReplies } from '../lib/agent'
import { display } from '../lib/fields'
import { useStore } from '../store'
import type { AssistedRequest } from '../types'

/** "Microsoft Ezinne Online (Natural) - English (Nigeria)" → "Ezinne (Natural) · Nigeria". */
const voiceLabel = (v: SpeechSynthesisVoice) => {
  const natural = /natural|online|neural/i.test(v.name)
  const name = v.name.replace(/^(Microsoft|Google)\s+/i, '').replace(/\s*(Online)?\s*\(Natural\)/i, '').replace(/\s*-\s*.*$/, '').trim()
  const region = new Intl.DisplayNames(['en'], { type: 'region' }).of(v.lang.split('-')[1] ?? '') ?? v.lang
  return `${name}${natural ? ' (natural)' : ''} · ${region}`
}

// The customer's side: a conversation with the Assisa assistant (light, large: design system Mode B).
export default function ChatPanel({ request }: { request: AssistedRequest }) {
  const { converse } = useStore()
  const voices = useVoiceList()
  // The staff's preferred voice is a device setting, not request data, so it may be remembered.
  const [voiceName, setVoiceName] = useState<string>(() => {
    try {
      return localStorage.getItem('assisa.voice') ?? ''
    } catch {
      return ''
    }
  })
  const voice = useVoice(voiceName || undefined)
  const chooseVoice = (name: string) => {
    setVoiceName(name)
    try {
      localStorage.setItem('assisa.voice', name)
    } catch {
      // Storage blocked: the choice lasts for this visit only.
    }
    voice.hush()
  }
  const [text, setText] = useState('')
  const [sound, setSound] = useState(canSpeak)
  // On reopening a draft, only what came after the customer's last words is read out again.
  const spokenUpTo = useRef(request.chat.filter((m) => m.from === 'customer').at(-1)?.id ?? 0)
  const list = useRef<HTMLOListElement>(null)

  const waiting = awaitingCustomer(request.phase)
  const choseVoice = request.notice?.choice === 'voice-or-text'
  // The mic is offered while choosing, and afterwards only if the customer chose to speak.
  const micOffered = canListen && waiting && (request.phase === 'greet' || choseVoice)
  const replies = quickReplies(request)
  const typingLabel = request.notice?.choice === 'staff-assisted' ? 'Staff typing for the customer' : 'Type your answer'

  const send = (value: string) => {
    const clean = value.trim()
    if (!clean || !waiting) return
    voice.hush()
    converse(request.id, clean)
    setText('')
  }

  const listenNow = () => voice.listen((heard) => converse(request.id, heard))

  // Read new assistant messages aloud, then listen again if the customer chose to speak.
  const lastId = request.chat.at(-1)?.id ?? 0
  useEffect(() => {
    const fresh = request.chat.filter((m) => m.id > spokenUpTo.current && m.from === 'assistant')
    if (!fresh.length) {
      spokenUpTo.current = lastId
      return
    }
    // A short delay, and the messages count as spoken only once speaking starts: React may start
    // this screen twice in development, and the first start's speech would be cancelled.
    const timer = window.setTimeout(() => {
      spokenUpTo.current = lastId
      const autoListen = choseVoice && canListen && awaitingCustomer(request.phase)
      if (sound) voice.speak(fresh.map((m) => m.text), autoListen ? listenNow : undefined)
      else if (autoListen) listenNow()
    }, 150)
    return () => window.clearTimeout(timer)
    // Only when a new message arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId])

  // Keep the newest message in view.
  useEffect(() => {
    list.current?.lastElementChild?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [lastId, voice.interim])

  const lastReadback = [...request.chat].reverse().find((m) => m.readback)?.id

  return (
    <section className="chat" aria-label="Conversation with the customer">
      <header className="chat-head">
        <div className="chat-who">
          <span className="chat-avatar" aria-hidden="true">A</span>
          <div>
            <b>Assisa assistant</b>
            <span>{voice.speaking ? 'Speaking…' : voice.listening ? 'Listening…' : 'Here to help with your complaint'}</span>
          </div>
        </div>
        {canSpeak && (
          <div className="chat-tools">
            {voices.length > 1 && (
              <select
                className="chat-voice"
                aria-label="Assistant voice"
                value={voiceName || voices[0]?.name}
                onChange={(e) => chooseVoice(e.target.value)}
              >
                {voices.map((v) => (
                  <option key={v.name} value={v.name}>{voiceLabel(v)}</option>
                ))}
              </select>
            )}
            <button
              type="button"
              className="chat-sound"
              aria-pressed={sound}
              onClick={() => {
                if (sound) voice.hush()
                setSound(!sound)
              }}
            >
              {sound ? 'Sound on' : 'Sound off'}
            </button>
          </div>
        )}
      </header>

      <ol className="chat-list" ref={list} aria-live="polite">
        {request.chat.map((m) =>
          m.readback && m.id === lastReadback ? (
            <li key={m.id} className="msg msg-assistant msg-card">
              <p className="card-title">Please check your complaint</p>
              <dl>
                {WORKFLOW.fields
                  .filter((f) => f.key !== 'description')
                  .map((f) => (
                    <div key={f.key}>
                      <dt>{f.label}</dt>
                      <dd>{display(fieldDef(f.key), request.values[f.key])}</dd>
                    </div>
                  ))}
              </dl>
              <p>Is this correct?</p>
            </li>
          ) : (
            <li key={m.id} className={`msg msg-${m.from}`}>
              {m.text}
            </li>
          ),
        )}
        {voice.listening && (
          <li className="msg msg-customer msg-live">{voice.interim || 'Listening…'}</li>
        )}
      </ol>

      <footer className="chat-foot">
        {voice.error && <p className="chat-error" role="alert">{voice.error}</p>}
        {waiting && replies.length > 0 && (
          <div className="replies" role="group" aria-label="Quick answers">
            {replies.map((r) => (
              <button key={r} type="button" className="reply" onClick={() => send(r)}>{r}</button>
            ))}
          </div>
        )}
        <form className="chat-input" onSubmit={(e: FormEvent) => { e.preventDefault(); send(text) }}>
          {micOffered && (
            <button
              type="button"
              className={`mic${voice.listening ? ' is-on' : ''}`}
              onClick={() => (voice.listening ? voice.stop() : listenNow())}
              aria-label={voice.listening ? 'Stop listening' : 'Tap to speak'}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" fill="currentColor" /></svg>
            </button>
          )}
          <label className="sr-only" htmlFor={`say-${request.id}`}>{typingLabel}</label>
          <input
            id={`say-${request.id}`}
            className="chat-text"
            autoComplete="off"
            value={text}
            disabled={!waiting}
            placeholder={waiting ? typingLabel : 'Waiting for the staff member…'}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" className="chat-send" disabled={!waiting || !text.trim()}>Send</button>
        </form>
        {canListen && (
          <p className="chat-note">Demo voice uses your browser’s speech service. Made-up details only, never a real customer.</p>
        )}
      </footer>
    </section>
  )
}
