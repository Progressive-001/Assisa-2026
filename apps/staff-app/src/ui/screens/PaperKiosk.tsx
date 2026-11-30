import { useLayoutEffect, useMemo, useRef } from 'react'
import { useStore } from '../../app/store'
import { formOf } from '../../data/forms'
import { openQuestion, quickReplies } from '../../features/assistant/agent'
import type { Language } from '../../features/language/lines'
import { layOutPaper } from '../../features/forms/paper'
import { writtenOnScreen } from '../../features/forms/realPage'
import { isKiosk } from '../../features/kiosk/kiosk'
import { frameToShow } from '../../features/kiosk/camera'
import { useRevealed } from '../../features/kiosk/useReveal'
import type { AssistedRequest, Workflow } from '../../types'
import PaperStage from '../organisms/PaperStage'
import Strip from '../organisms/PaperStrip'

// The form-first kiosk: the bank's form is the screen.
//
// Ported from the agon-agent reference (docs/PAPER_ON_SCREEN.md). What this file does is the joining:
// the request engine decides what is asked and what is written, features/forms/paper.ts works out
// where every box sits, and PaperStage draws it and aims the camera. Nothing here holds state of its
// own beyond the camera's target, so the screen cannot disagree with the request it is showing.

/** A form and the draft being filled on it. */
export type Props = {
  form: Workflow
  request: AssistedRequest
  /** The boxes an answer has just landed in, so the camera can go to them. */
  written?: readonly string[]
  /** Whether the customer may talk now (the voice is up and ready): "just talk" is only honest then. */
  canTalk?: boolean
  /** The microphone: what a customer tapping it does. */
  onTalk?: () => void
  onReadToMe?: () => void
  onLanguage?: () => void
}

/** The bank's name, the form's code and its two printed titles.
 *
 *  A real form carries its own number in the corner (the reference prints `FORM MTB-AO-01`). Ours are
 *  read from an upload and have no number of their own, so one is made from the form's name and its
 *  id: stable for a given form, so the same form always prints the same code. */
export function codeFor(form: Workflow): string {
  const initials = form.name
    .split(/\s+/)
    .filter((w) => /[a-z]/i.test(w))
    .map((w) => w[0]!.toUpperCase())
    .slice(0, 2)
    .join('')
  let mark = 0
  for (const ch of form.id) mark = (mark * 31 + ch.charCodeAt(0)) % 100
  return `SBB-${initials || 'FR'}-${String(mark).padStart(2, '0')}`
}

function titlesOf(form: Workflow) {
  return {
    bank: form.institution ?? 'Sandbox Bank Plc',
    code: codeFor(form),
    title: form.name,
    subtitle: form.summary,
  }
}

export default function PaperKiosk({ form, request, written, canTalk = true, onTalk, onReadToMe, onLanguage }: Props) {
  const { converse } = useStore()
  const root = useRef<HTMLDivElement>(null)

  // The strip sits under the kiosk's bar, whatever height that bar is in this language and on this
  // screen. Measured rather than assumed: the bar wraps its bank name on a narrow phone.
  useLayoutEffect(() => {
    const bar = root.current?.closest('.kiosk')?.querySelector<HTMLElement>('.kb-bar')
    const host = root.current
    if (!bar || !host) return
    const set = () => host.style.setProperty('--pb-bar', `${Math.round(bar.getBoundingClientRect().height) + bar.getBoundingClientRect().top}px`)
    set()
    const watcher = new ResizeObserver(set)
    watcher.observe(bar)
    return () => watcher.disconnect()
  }, [])
  const { bank, code, title, subtitle } = titlesOf(form)
  const revealed = useRevealed(request.id)
  // At the kiosk the screen is in a public room, so a private answer is written masked until the
  // customer asks to see it — the same rule the conversation has always followed.
  const hide = isKiosk() && !revealed

  // Where everything sits. A form being asked about today changes only which section is marked, so the
  // pagination is worked out from the form and the marked section from the question.
  const paper = useMemo(() => layOutPaper(form, request.asking?.key ?? undefined), [form, request.asking?.key])

  const writtenValues = useMemo(() => {
    const map = new Map<string, string>()
    for (const def of form.fields) {
      const v = request.values[def.key]
      const text = writtenOnScreen(def, v, hide)
      if (text) map.set(def.key, text)
    }
    return map
  }, [form, request.values, hide])

  const ticked = useMemo(() => {
    const map = new Map<string, string>()
    for (const def of form.fields) {
      if (def.kind !== 'choice') continue
      const v = request.values[def.key]
      if (v?.value) map.set(def.key, v.value)
    }
    return map
  }, [form, request.values])

  // The camera goes to the box being asked about, else the one just written, else the first question
  // with no answer yet. That last case is what stops it pulling back to the whole sheet at the first
  // question, which is the moment the customer is looking hardest.
  const answered = useMemo(() => new Set(writtenValues.keys()), [writtenValues])
  const target = frameToShow({ asked: request.asking?.key, written, paper, answered })

  // Her question and her suggestion come from the engine, not from this screen: one source for what
  // she says, so the caption can never drift from the words she is speaking.
  const caption = openQuestion(request, form)
  const suggestion = quickReplies(request)[0]
  const lang = (request.language ?? 'en') as Language

  return (
    // `--pb-bar` is where the strip starts: below the kiosk's own bar, measured, so the caption's fade
    // never covers the bank's name and the way out.
    <div className="pk" ref={root}>
      <Strip
        lang={lang}
        caption={caption}
        progress={progressOf(paper, writtenValues)}
        suggestion={suggestion}
        state={request.phase === 'ask' || request.phase === 'name' || request.phase === 'story' ? 'waiting' : 'writing'}
        onSay={(text) => void converse(request.id, text)}
        onReadToMe={onReadToMe}
        onLanguage={onLanguage}
        canTalk={canTalk}
        onTalk={onTalk}
      />
      <PaperStage
        paper={paper}
        target={target}
        written={writtenValues}
        ticked={ticked}
        bank={bank}
        code={code}
        title={title}
        subtitle={subtitle}
      />
    </div>
  )
}

/** How much of the form is written: the share of its questions that have an answer. */
export function progressOf(paper: { order: readonly string[] }, written: ReadonlyMap<string, string>): number {
  if (!paper.order.length) return 0
  const done = paper.order.filter((k) => written.has(k)).length
  return (done / paper.order.length) * 100
}

/** The same screen for a form with no draft yet (the kiosk showing the form before it starts). */
export function PaperForm({ form }: { form: Workflow }) {
  return <PaperKiosk form={form} request={blankRequest(form)} />
}

/** A form with nothing in it yet, to show before the conversation starts. */
export function blankRequest(form: Workflow): AssistedRequest {
  return {
    id: '',
    workflowId: form.id,
    branch: '',
    staffName: '',
    createdAt: 0,
    status: 'draft',
    phase: 'greet',
    asking: null,
    chat: [],
    notice: null,
    identity: { state: 'not-checked' },
    narrative: '',
    quarantined: 0,
    values: {},
    version: 0,
    confirmedVersion: null,
    handoff: 'sandbox',
    idempotencyKey: 'preview',
    audit: [],
    channel: 'kiosk',
  }
}

export { formOf }
