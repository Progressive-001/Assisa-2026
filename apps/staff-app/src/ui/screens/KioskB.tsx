import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useStore } from '../../app/store'
import { WORKFLOW } from '../../data/workflow'
import { partOfDay } from '../../features/assistant/agent'
import { publishedForms } from '../../features/forms/formsApi'
import { branchStaff, FINISH_CLEAR_S, STILL_THERE_MS, WIPE_AFTER_S, type KioskStaff } from '../../features/kiosk/kiosk'
import { howOf, stepOf, useVisit, type Rating } from '../../features/kiosk/measure'
import { linesFor, type Language } from '../../features/language/lines'
import type { AssistedRequest, Workflow } from '../../types'
import TurnLine from '../atoms/TurnLine'
import KioskForm from '../molecules/KioskForm'
import KioskRating from '../molecules/KioskRating'
import ChatPanel from '../organisms/ChatPanel'
import { LeaveKiosk } from './KioskScreen'

// The branch kiosk, Design B (one conversation): no separate screens. The welcome is Assisa's own
// greeting, set large; then she asks each choice herself (language, who is attending, the form, speak
// or type), with big answers to tap under her question. The customer's answers stay in the thread as
// their replies, and tapping one asks that question again. The bank's form shows as soon as they
// choose it, and fills in beside the conversation (on a phone, behind "Form"). Then the reference, and
// a clean slate. Walking away hides everything at once, then wipes it.

type Ask = 'language' | 'staff' | 'form' | 'how'
const ASKS: Ask[] = ['language', 'staff', 'form', 'how']
type Stage = 'welcome' | 'thread' | 'finish'
/** Who the customer chose: a staff member, or anyone available (no name). */
type Chosen = { name?: string }
/** One line Assisa says, with a smaller line under it. */
type Said = { text: string; sub?: string }

const LANGS: { id: Language | 'yo' | 'ig' | 'ha'; native: string; live: boolean }[] = [
  { id: 'en', native: 'English', live: true },
  { id: 'pcm', native: 'Pidgin', live: true },
  { id: 'yo', native: 'Yorùbá', live: false },
  { id: 'ig', native: 'Igbo', live: false },
  { id: 'ha', native: 'Hausa', live: false },
]

const initials = (name: string) =>
  name
    .replace(/^(mr|mrs|ms|miss|dr)\.?\s+/i, '')
    .split(/[\s.]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase())
    .slice(0, 2)
    .join('')

const Icon = {
  complaint: <path fill="currentColor" d="M4 4h16v12H7l-3 3V4Zm7 3v4h2V7h-2Zm0 6v2h2v-2h-2Z" />,
  form: <path fill="currentColor" d="M6 2h9l5 5v15H6V2Zm8 1.5V8h4.5L14 3.5ZM8 11v2h8v-2H8Zm0 4v2h8v-2H8Z" />,
  mic: <path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" />,
  keys: <path fill="currentColor" d="M3 6h18v12H3V6Zm2 2v2h2V8H5Zm4 0v2h2V8H9Zm4 0v2h2V8h-2Zm4 0v2h2V8h-2ZM5 12v2h2v-2H5Zm4 0v2h2v-2H9Zm4 0v2h2v-2h-2Zm4 0v2h2v-2h-2ZM7 15v1h10v-1H7Z" />,
  pen: <path fill="currentColor" d="M4 17.3V20h2.7l8-8L12 9.3l-8 8ZM18.7 7.9a1 1 0 0 0 0-1.4l-1.2-1.2a1 1 0 0 0-1.4 0L14.9 6.5l2.6 2.6 1.2-1.2Z" />,
  restart: <path fill="currentColor" d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8Z" />,
  arrow: <path fill="currentColor" d="M13.2 5.3 11.8 6.7 16.1 11H4v2h12.1l-4.3 4.3 1.4 1.4L20 12l-6.8-6.7Z" />,
  lock: <path fill="currentColor" d="M17 9V7a5 5 0 0 0-10 0v2H5v12h14V9h-2ZM9 7a3 3 0 0 1 6 0v2H9V7Zm4 9.7V19h-2v-2.3a2 2 0 1 1 2 0Z" />,
  id: <path fill="currentColor" d="M2 5h20v14H2V5Zm2 2v10h16V7H4Zm4 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm-3 6.5C5 14.1 6.6 13.5 8 13.5s3 .6 3 2V16H5v-.5ZM13 9h5v1.5h-5V9Zm0 3h5v1.5h-5V12Z" />,
  close: <path fill="currentColor" d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5Z" />,
}
const Svg = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 24" aria-hidden="true">{children}</svg>

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** A wide screen: the form sits beside the conversation. Narrower: behind the "Form" button. */
const WIDE = '(min-width: 960px)'
function useWide() {
  const [wide, setWide] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(WIDE).matches)
  useEffect(() => {
    const query = matchMedia(WIDE)
    const change = () => setWide(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])
  return wide
}

/** Seconds left, one a second; at none, `onEnd`. */
function useCountdown(total: number, onEnd: () => void) {
  const [left, setLeft] = useState(total)
  useEffect(() => {
    if (left <= 0) return onEnd()
    const t = window.setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => window.clearTimeout(t)
  }, [left, onEnd])
  return left
}

export default function KioskB({ onLeave, onNext }: { onLeave: () => void; onNext: (lang: Language) => void }) {
  const { session, forms, requests, startKiosk, wipe } = useStore()
  const [stage, setStage] = useState<Stage>('welcome')
  // The language of the hello they tapped: Assisa asks the language in it.
  const [greet, setGreet] = useState<Language>('en')
  const [lang, setLang] = useState<Language>()
  const [staff, setStaff] = useState<Chosen>()
  const [form, setForm] = useState<Workflow>()
  const [id, setId] = useState<string>()
  const [away, setAway] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [sure, setSure] = useState(false)
  const [staffList, setStaffList] = useState<KioskStaff[]>([])
  const wide = useWide()
  const request = requests.find((r) => r.id === id)
  const T = linesFor(lang ?? greet)
  const choices = [WORKFLOW, ...publishedForms(forms)]

  useEffect(() => {
    if (session) void branchStaff(session).then(setStaffList)
  }, [session])

  // The question open now: the first one not answered. None once the conversation has started.
  const asking: Ask | undefined = stage !== 'thread' || id ? undefined : !lang ? 'language' : !staff ? 'staff' : !form ? 'form' : 'how'
  const measure = useVisit('B', stage === 'welcome' ? 'welcome' : stage === 'finish' ? 'finish' : (asking ?? stepOf('chat', request)), { lang, how: howOf(request) })

  const reset = useCallback(() => {
    setStage('welcome')
    setLang(undefined)
    setStaff(undefined)
    setForm(undefined)
    setId(undefined)
    setAway(false)
    setFormOpen(false)
    setSure(false)
  }, [])
  /** The customer finished or walked away: their form leaves the tablet, and the next customer comes. */
  const cleanSlate = useCallback(
    (wipedId?: string) => {
      if (wipedId) wipe(wipedId)
      onNext(lang ?? greet)
      reset()
    },
    [wipe, onNext, lang, greet, reset],
  )
  const walkedAway = useCallback(() => {
    measure.end('away')
    cleanSlate(id)
  }, [measure, cleanSlate, id])
  const finished = useCallback(() => cleanSlate(id), [cleanSlate, id])

  // Walking away: no touch, typing or conversation for a while → hide everything at once and ask.
  const lastActive = useRef(0)
  const touch = () => {
    lastActive.current = Date.now()
  }
  const chatLength = request ? request.chat.length + (request.pending ? 1 : 0) : 0
  useEffect(() => {
    lastActive.current = Date.now()
  }, [chatLength, stage, asking])
  useEffect(() => {
    if (stage !== 'thread' || away) return
    const timer = window.setInterval(() => {
      if (Date.now() - lastActive.current > STILL_THERE_MS) setAway(true)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [stage, away])

  // Confirmed: Assisa says the reference is on the screen, then the reference shows.
  const confirmed = request?.phase === 'confirmed'
  useEffect(() => {
    if (stage !== 'thread' || !confirmed) return
    const t = window.setTimeout(() => setStage('finish'), 6000)
    return () => window.clearTimeout(t)
  }, [stage, confirmed])

  // "Start over" asks once more before clearing; the question goes after a few seconds.
  useEffect(() => {
    if (!sure) return
    const t = window.setTimeout(() => setSure(false), 4000)
    return () => window.clearTimeout(t)
  }, [sure])
  const startOver = () => {
    if (!sure) return setSure(true)
    if (id) wipe(id)
    reset()
  }

  // Keep Assisa's open question in view, with its answers under it.
  const stream = useRef<HTMLDivElement>(null)
  const current = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = stream.current
    const now = current.current
    if (!box || !now) return
    const top = box.scrollTop + now.getBoundingClientRect().top - box.getBoundingClientRect().top - 24
    box.scrollTo({ top: Math.min(box.scrollHeight - box.clientHeight, top), behavior: reduceMotion() ? 'auto' : 'smooth' })
  }, [asking, stage, wide])

  /** Tap an answer: that question again (and the ones after it). */
  const change = (ask: Ask) => {
    if (id) return
    if (ask === 'language') setLang(undefined)
    if (ask === 'language' || ask === 'staff') setStaff(undefined)
    setForm(undefined)
    setFormOpen(false)
  }
  const begin = (choice: 'voice-or-text' | 'text-touch') => {
    if (!lang || !form) return
    const made = startKiosk({ formId: form.id, language: lang, choice, staff: staff?.name, met: true })
    if (made) setId(made)
  }

  // ── The thread: Assisa's turns, her questions' answers to tap, the customer's replies ──
  const G = linesFor(greet)
  const other = linesFor(greet === 'en' ? 'pcm' : 'en')
  const say = (key: string, lines: Said[], now: boolean, extra?: ReactNode) => (
    <div key={key} className={`kb-say${now ? ' is-now' : ''}`} ref={now ? current : undefined}>
      <span className="kb-who" aria-hidden="true">A</span>
      <div className="kb-lines">
        {lines.map((l) => (
          <p key={l.text}>
            {l.text}
            {l.sub && <small>{l.sub}</small>}
          </p>
        ))}
        {extra}
      </div>
    </div>
  )
  const reply = (ask: Ask, body: ReactNode) =>
    !id && ask !== 'how' ? (
      <button key={`r-${ask}`} type="button" className="kb-me" onClick={() => change(ask)} title={T.kioskChangeTip}>
        {body}
        <span className="kb-chg">
          <Svg>{Icon.pen}</Svg>
          <b>{T.kioskChange}</b>
        </span>
      </button>
    ) : (
      <div key={`r-${ask}`} className="kb-me">{body}</div>
    )
  const tile = (key: string, i: number, onClick: () => void, body: ReactNode, disabled = false) => (
    <button key={key} type="button" className="kb-tile" style={{ '--i': i } as CSSProperties} onClick={onClick} disabled={disabled}>
      {body}
    </button>
  )

  const questions: Record<Ask, Said[]> = {
    language: [{ text: G.kioskAskLanguage, sub: other.kioskAskLanguage }],
    staff: [{ text: T.kioskStaff, sub: T.kioskStaffSub }],
    form: [...(staff && !staff.name ? [{ text: T.kioskAnyoneNoted }] : []), { text: T.kioskForm, sub: T.kioskFormSub }],
    how: [{ text: T.kioskFormHere, sub: wide ? T.kioskFormBeside : T.kioskFormTapToSee }, { text: T.kioskHow }],
  }
  const answers: Record<Ask, ReactNode> = {
    language: (
      <div key="t-language" className="kb-tiles kb-tiles-language" role="group" aria-label={G.kioskAskLanguage}>
        {LANGS.map((l, i) =>
          tile(l.id, i, () => setLang(l.id as Language), <>
            <span className="kb-native">{l.native}</span>
            {!l.live && <small className="kb-soon">{G.kioskSoon}</small>}
          </>, !l.live),
        )}
      </div>
    ),
    staff: (
      <div key="t-staff" className="kb-tiles kb-tiles-staff" role="group" aria-label={T.kioskStaff}>
        {staffList.map((s, i) => tile(s.name, i, () => setStaff({ name: s.name }), <>
          <span className="kb-ini">{initials(s.name)}</span>
          <b>{s.name}</b>
        </>))}
        {tile('anyone', staffList.length, () => setStaff({}), <>
          <span className="kb-ini is-any" aria-hidden="true">★</span>
          <b>{T.kioskAnyoneTitle}</b>
          <small>{T.kioskAnyoneSub}</small>
        </>)}
      </div>
    ),
    form: (
      <div key="t-form" className="kb-tiles kb-tiles-form" role="group" aria-label={T.kioskForm}>
        {choices.map((f, i) => tile(f.id, i, () => setForm(f), <>
          <span className="kb-glyph"><Svg>{f.id === WORKFLOW.id ? Icon.complaint : Icon.form}</Svg></span>
          <b>{f.name}</b>
        </>))}
      </div>
    ),
    how: (
      <div key="t-how" className="kb-tiles kb-tiles-how" role="group" aria-label={T.kioskHow}>
        {tile('speak', 0, () => begin('voice-or-text'), <>
          <span className="kb-glyph"><Svg>{Icon.mic}</Svg></span>
          <b>{T.kioskSpeak}</b>
          <small>{T.kioskSpeakSub}</small>
        </>)}
        {tile('type', 1, () => begin('text-touch'), <>
          <span className="kb-glyph"><Svg>{Icon.keys}</Svg></span>
          <b>{T.kioskType}</b>
          <small>{T.kioskTypeSub}</small>
        </>)}
      </div>
    ),
  }
  const chose: Record<Ask, ReactNode> = {
    language: <span>{LANGS.find((l) => l.id === lang)?.native}</span>,
    staff: staff?.name ? (
      <>
        <span className="kb-me-ini">{initials(staff.name)}</span>
        <span>{staff.name}</span>
      </>
    ) : (
      <>
        <span className="kb-me-ini is-any" aria-hidden="true">★</span>
        <span>{T.kioskAnyoneTitle}</span>
      </>
    ),
    form: (
      <>
        <Svg>{form?.id === WORKFLOW.id ? Icon.complaint : Icon.form}</Svg>
        <span>{form?.name}</span>
      </>
    ),
    how: (
      <>
        <Svg>{howOf(request) === 'speak' ? Icon.mic : Icon.keys}</Svg>
        <span>{howOf(request) === 'speak' ? T.kioskSpeak : T.kioskType}</span>
      </>
    ),
  }
  // On a phone, the form's preview sits in the thread: tap it to see the whole form.
  const preview = form && !wide && (
    <button type="button" className="kb-peek" onClick={() => setFormOpen(true)} aria-label={T.kioskSeeForm}>
      <span className="kb-peek-page" aria-hidden="true">
        <KioskForm form={form} />
      </span>
      <span className="kb-peek-go">
        <Svg>{Icon.form}</Svg>
        {T.kioskSeeForm}
      </span>
    </button>
  )

  const thread: ReactNode[] = [say('hello', [{ text: `${G.kioskGood({ partOfDay: partOfDay() })} ${G.kioskIAm} ${G.kioskWelcome}` }], false)]
  for (const ask of ASKS) {
    const open = ask === asking
    thread.push(say(`q-${ask}`, questions[ask], open, ask === 'how' ? preview : undefined))
    thread.push(open ? answers[ask] : reply(ask, chose[ask]))
    if (open) break
  }

  const native = LANGS.find((l) => l.id === lang)?.native

  return (
    <div className="kiosk kb" onPointerDown={touch} onKeyDown={touch}>
      <header className="kiosk-bar kb-bar">
        <span className="kiosk-mark" aria-hidden="true">A</span>
        <span className="kiosk-bank">
          <b>{session?.branch}</b>
          <small>Assisa</small>
        </span>
        <span className="kb-right">
          {stage === 'welcome' && <Now />}
          {stage !== 'welcome' && native && <span className="kiosk-lang">{native}</span>}
          {stage === 'thread' && form && !wide && (
            <button type="button" className={`kb-tool kb-form-tool${formOpen ? ' is-on' : ''}`} aria-pressed={formOpen} onClick={() => setFormOpen((o) => !o)} title={T.kioskFormTip} data-tip={T.kioskFormTip}>
              <Svg>{Icon.form}</Svg>
              <span>{T.kioskFormButton}</span>
            </button>
          )}
          {stage === 'thread' && (
            <button type="button" className={`kb-tool${sure ? ' is-sure' : ''}`} onClick={startOver} title={T.kioskStartOver}>
              <Svg>{Icon.restart}</Svg>
              <span>{sure ? T.kioskStartOverSure : T.kioskStartOver}</span>
            </button>
          )}
          <button type="button" className="kiosk-staff" onClick={() => setLeaving(true)}>Staff</button>
        </span>
      </header>

      <main className="kiosk-view kb-view">
        {stage === 'welcome' && (
          <Welcome
            onStart={(l) => {
              setGreet(l)
              setStage('thread')
            }}
          />
        )}

        {stage === 'thread' && !away && (
          <div className={`kb-body${form ? ' has-form' : ''}${formOpen ? ' is-form-open' : ''}`}>
            <div className="kb-thread">
              {request ? (
                <ChatPanel request={request} lead={<div className="kb-col is-past">{thread}</div>} />
              ) : (
                <>
                  <div className="kb-stream" ref={stream}>
                    <div className="kb-col" aria-live="polite">{thread}</div>
                  </div>
                  <div className="kb-dock">
                    <TurnLine state="listening" label={T.kioskYourTurn} onTap={() => {}} disabled />
                    <p className="kb-status">{T.kioskYourTurn}</p>
                  </div>
                </>
              )}
            </div>
            {form && (wide || formOpen) && (
              <aside className="kb-form" aria-label={T.kioskYourForm}>
                <header className="kb-form-head">
                  <span>
                    <Svg>{Icon.form}</Svg>
                    {request ? T.kioskYourFormLive : T.kioskYourForm}
                  </span>
                  {!wide && (
                    <button type="button" className="kb-tool" onClick={() => setFormOpen(false)}>
                      <Svg>{Icon.close}</Svg>
                      <span>{T.kioskBackToChat}</span>
                    </button>
                  )}
                </header>
                <div className="kb-form-page">
                  <KioskForm form={form} request={request} />
                </div>
              </aside>
            )}
          </div>
        )}

        {stage === 'finish' && request && !away && (
          <Finish request={request} staff={staff?.name} lang={lang ?? greet} onDone={finished} onRate={measure.rate} />
        )}

        {away && <Away lang={lang ?? greet} onStay={() => setAway(false)} onWipe={walkedAway} />}
      </main>

      {leaving && (
        <LeaveKiosk
          onCancel={() => setLeaving(false)}
          onLeave={() => {
            if (id) wipe(id)
            onLeave()
          }}
        />
      )}
    </div>
  )
}

/** The date and time, on the welcome: a tablet on the wall looks alive. */
function Now() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 15000)
    return () => window.clearInterval(t)
  }, [])
  return (
    <span className="kb-now">
      {now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · {now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
    </span>
  )
}

/** While nobody is using it: Assisa's hello, large, in English and Pidgin by turns. */
function Welcome({ onStart }: { onStart: (lang: Language) => void }) {
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setTurn((n) => n + 1), 4000)
    return () => window.clearInterval(t)
  }, [])
  const lang: Language = turn % 2 ? 'pcm' : 'en'
  const T = linesFor(lang)
  return (
    // The whole welcome starts it (the Start button is the one to find by keyboard).
    <div className="kb-welcome" onClick={() => onStart(lang)}>
      <div className="kb-wcol">
        <div className="kb-lswitch" aria-hidden="true">
          <span key={`en-${turn}`} className={lang === 'en' ? 'is-on' : ''}>English</span>
          <span key={`pcm-${turn}`} className={lang === 'pcm' ? 'is-on' : ''}>Pidgin</span>
        </div>
        <h1 key={turn} className="kb-hello">
          <span className="kb-gm">{T.kioskGood({ partOfDay: partOfDay() })}</span>
          <br />
          {T.kioskIAm}
          <br />
          {T.kioskWelcome}
        </h1>
        <div className="kb-wline">
          <TurnLine state="waiting" label={T.kioskBegin} onTap={() => onStart(lang)} />
        </div>
        <div className="kb-wrow">
          <button
            type="button"
            className="kb-start"
            onClick={(e) => {
              e.stopPropagation()
              onStart(lang)
            }}
          >
            {T.kioskBegin}
            <Svg>{Icon.arrow}</Svg>
          </button>
          <p className="kb-promise">
            <span>{T.kioskPromiseTalk}</span>
            <span>{T.kioskPromiseLanguage}</span>
            <span>{T.kioskPromiseCleared}</span>
          </p>
        </div>
      </div>
    </div>
  )
}

/** A countdown you can see: a ring that empties, with the seconds in it. */
function Dial({ left, total, big = false }: { left: number; total: number; big?: boolean }) {
  const ring = 2 * Math.PI * 44
  return (
    <span className={`kb-dial${big ? ' is-big' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 100 100">
        <circle className="kb-dial-track" cx="50" cy="50" r="44" />
        <circle className="kb-dial-arc" cx="50" cy="50" r="44" strokeDasharray={ring} strokeDashoffset={ring * (1 - left / total)} />
      </svg>
      <b>{left}</b>
    </span>
  )
}

/** The end: the thread is gone; only the reference, who to see, and "with your ID". Then a clean slate. */
function Finish({ request, staff, lang, onDone, onRate }: { request: AssistedRequest; staff?: string; lang: Language; onDone: () => void; onRate: (r: Rating) => void }) {
  const T = linesFor(lang)
  const left = useCountdown(FINISH_CLEAR_S, onDone)
  return (
    <section className="kb-finish">
      <div className="kb-col">
        <div className="kb-say is-now">
          <span className="kb-who" aria-hidden="true">A</span>
          <div className="kb-lines">
            <p>{T.kioskReady}</p>
          </div>
        </div>
        <div className="kb-ref">
          <span className="kb-ref-label">{T.kioskReference}</span>
          <p className="kb-ref-no">{request.id}</p>
          <div className="kb-goto">
            <span className={`kb-ini${staff ? '' : ' is-any'}`} aria-hidden="true">{staff ? initials(staff) : '★'}</span>
            <p>
              {staff ? (
                <>
                  {T.kioskGoTo} <b>{staff}</b>
                </>
              ) : (
                <b>{T.kioskGoToDesk}</b>
              )}
              <span className="kb-id">
                <Svg>{Icon.id}</Svg>
                {T.kioskWithId}
              </span>
            </p>
          </div>
          <div className="kb-actions">
            <button type="button" className="kb-done" onClick={onDone}>{T.kioskDone}</button>
            <span className="kb-clock" aria-live="polite">
              <Dial left={left} total={FINISH_CLEAR_S} />
              {T.kioskClearing({ seconds: left })}
            </span>
          </div>
        </div>
        <KioskRating lang={lang} onRate={onRate} />
        <p className="kb-status kb-hidden">
          <Svg>{Icon.lock}</Svg>
          {T.kioskHidden}
        </p>
      </div>
    </section>
  )
}

/** The customer stopped: everything is already hidden. Wiped unless they answer. */
function Away({ lang, onStay, onWipe }: { lang: Language; onStay: () => void; onWipe: () => void }) {
  const T = linesFor(lang)
  const left = useCountdown(WIPE_AFTER_S, onWipe)
  return (
    <div className="kb-away" role="alertdialog" aria-labelledby="kb-away-title">
      <div className="kb-away-box">
        <Dial left={left} total={WIPE_AFTER_S} big />
        <h1 id="kb-away-title">{T.kioskAway}</h1>
        <p>{T.kioskAwaySub}</p>
        <button type="button" className="kb-still" onClick={onStay}>{T.kioskStillHere}</button>
        <p className="kb-small" aria-live="polite">{T.kioskWiping({ seconds: left })}</p>
      </div>
    </div>
  )
}
