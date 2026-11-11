import { useState } from 'react'
import type { FieldDef } from '../../types'
import type { FormEdit } from '../../features/forms/normalise'

const KIND: Record<FieldDef['kind'], string> = {
  text: 'Words',
  longtext: 'A longer answer',
  choice: 'Pick one',
  money: 'Amount in naira',
  date: 'Date',
  phone: 'Phone number',
  account: 'Account number',
  email: 'Email',
  address: 'Address',
  reference: 'Reference',
}

/** How the detail is said aloud in the branch: a short chip, the full words on hover. */
const privacy = (def: FieldDef) =>
  def.spoken === 'masked' ? { short: 'Last 4 digits', tip: 'Said aloud as the last 4 digits only' }
  : def.spoken === 'omit' ? { short: 'Not said aloud', tip: 'Never said aloud: checked on screen' }
  : undefined

const NO_WORDING = { question: '', simpler: '', askFor: '' }

/** A small chip with its own tooltip (and the same words for screen readers). */
function TipChip({ className, label, tip }: { className: string; label: string; tip: string }) {
  return (
    <span className={`fq-chip ${className}`} tabIndex={0} data-tip={tip}>
      {label}
      <span className="sr-only">: {tip}</span>
    </span>
  )
}

type Props = {
  def: FieldDef
  n: number
  /** A draft: the wording can be changed, and the question removed. */
  editable: boolean
  onEdit: (edit: FormEdit) => Promise<string | undefined>
  /** The questions are being written in Pidgin just now. */
  writingPidgin?: boolean
}

// One question on the form, as Assisa will ask it: the words she says first, then what kind of
// answer, whether it's needed and how private it is, as small chips; the simpler words and the
// Pidgin under it. On a draft, a quiet pencil turns the row into its own editor.
export default function FormQuestionCard({ def, n, editable, onEdit, writingPidgin }: Props) {
  const [editing, setEditing] = useState(false)
  const [question, setQuestion] = useState(def.question ?? '')
  const [simpler, setSimpler] = useState(def.simpler ?? '')
  const [pcm, setPcm] = useState(NO_WORDING)
  // The Pidgin as it was when editing began: only what staff change is sent, so Pidgin written
  // meanwhile isn't taken away.
  const [pcmFrom, setPcmFrom] = useState(NO_WORDING)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const staff = def.route === 'staff-only'
  const quiet = privacy(def)
  // The customer's name is always asked, and always needed.
  const fixed = def.key === 'customerName'
  const canEdit = editable && !(staff && fixed)

  const startEditing = () => {
    const from = { question: def.pcm?.question ?? '', simpler: def.pcm?.simpler ?? '', askFor: def.pcm?.askFor ?? '' }
    setQuestion(def.question ?? '')
    setSimpler(def.simpler ?? '')
    setPcm(from)
    setPcmFrom(from)
    setError(undefined)
    setEditing(true)
  }
  const stopEditing = () => {
    setEditing(false)
    setQuestion(def.question ?? '')
    setSimpler(def.simpler ?? '')
    setError(undefined)
  }
  const changedPidgin = () => {
    const parts = (['question', 'simpler', ...(def.askFor ? ['askFor' as const] : [])] as const).filter((p) => pcm[p].trim() !== pcmFrom[p])
    return parts.length ? Object.fromEntries(parts.map((p) => [p, pcm[p].trim()])) : undefined
  }

  const run = async (edit: FormEdit) => {
    setBusy(true)
    setError(undefined)
    const wrong = await onEdit(edit)
    setBusy(false)
    if (wrong) setError(wrong)
    return !wrong
  }

  const chips = (
    <span className="fq-chips">
      <span className="fq-chip">{KIND[def.kind]}</span>
      <span className={`fq-chip${def.required ? ' is-needed' : ''}`}>{def.required ? 'Needed' : 'Optional'}</span>
      {quiet && <TipChip className="is-private" label={quiet.short} tip={quiet.tip} />}
      {staff && <TipChip className="is-staff" label="Staff fill in" tip="The staff member fills this in from the bank’s records. Assisa never asks the customer." />}
    </span>
  )

  return (
    <li className={`fq${staff ? ' is-staff' : ''}${editing ? ' is-editing' : ''}`}>
      <span className="fq-n" aria-hidden="true">{n}</span>
      <div className="fq-body">
        {editing ? (
          <form
            className="fq-edit"
            aria-label={`Change: ${def.label}`}
            onSubmit={(e) => {
              e.preventDefault()
              if (staff) return setEditing(false)
              const pidgin = changedPidgin()
              void run({ key: def.key, question: question.trim(), simpler: simpler.trim(), ...(pidgin ? { pcm: pidgin } : {}) }).then((ok) => ok && setEditing(false))
            }}
          >
            <p className="fq-edit-head">
              <b>{def.label}</b>
              {chips}
            </p>
            {!staff && (
              <>
                <div className="fq-edit-grid">
                  <label>
                    <span>Assisa asks</span>
                    <textarea value={question} onChange={(e) => setQuestion(e.target.value)} rows={2} maxLength={200} autoFocus />
                  </label>
                  <label>
                    <span>If the customer is unsure</span>
                    <textarea value={simpler} onChange={(e) => setSimpler(e.target.value)} rows={2} maxLength={200} />
                  </label>
                </div>
                <fieldset className="fq-edit-pcm">
                  <legend>In Pidgin <span>· left empty, Assisa asks in English</span></legend>
                  <div className="fq-edit-grid">
                    <label>
                      <span>Assisa asks</span>
                      <textarea value={pcm.question} onChange={(e) => setPcm({ ...pcm, question: e.target.value })} rows={2} maxLength={200} />
                    </label>
                    <label>
                      <span>If the customer is unsure</span>
                      <textarea value={pcm.simpler} onChange={(e) => setPcm({ ...pcm, simpler: e.target.value })} rows={2} maxLength={200} />
                    </label>
                    {def.askFor && (
                      <label>
                        <span>When they say they have it</span>
                        <textarea value={pcm.askFor} onChange={(e) => setPcm({ ...pcm, askFor: e.target.value })} rows={2} maxLength={200} />
                      </label>
                    )}
                  </div>
                </fieldset>
              </>
            )}
            <div className="fq-edit-foot">
              {!fixed && (
                <label className="fq-needed">
                  <input type="checkbox" checked={def.required} disabled={busy} onChange={() => void run({ key: def.key, required: !def.required })} />
                  <span>The customer must answer</span>
                </label>
              )}
              {!fixed && (
                <button type="button" className="fq-remove" disabled={busy} onClick={() => void run({ key: def.key, remove: true })}>
                  Remove the question
                </button>
              )}
              <span className="fq-edit-gap" />
              <button type="button" className="ghost small-btn" disabled={busy} onClick={stopEditing}>{staff ? 'Done' : 'Cancel'}</button>
              {!staff && <button type="submit" className="secondary small-btn" disabled={busy}>Save wording</button>}
            </div>
          </form>
        ) : (
          <>
            {staff ? (
              <p className="fq-say is-staff">{def.label}</p>
            ) : (
              <p className="fq-say">“{def.question}”</p>
            )}
            <p className="fq-meta">
              {!staff && <span className="fq-label">{def.label}</span>}
              {chips}
            </p>
            {!staff && def.simpler && def.simpler !== def.question && <p className="fq-simpler">If they’re unsure: “{def.simpler}”</p>}
            {def.options && (
              <ul className="fq-options" aria-label="Answers">
                {def.options.map((o) => <li key={o}>{o}</li>)}
              </ul>
            )}
            {def.hint && <p className="fq-hint">{def.hint}</p>}
            {!staff && (
              <p className={`fq-pcm${def.pcm?.question ? '' : ' is-missing'}`}>
                <span className="fq-pcm-k">Pidgin</span>
                {def.pcm?.question ? (
                  <span>
                    “{def.pcm.question}”
                    {def.pcm.simpler && def.pcm.simpler !== def.pcm.question && <small>If they’re unsure: “{def.pcm.simpler}”</small>}
                  </span>
                ) : (
                  <span>{writingPidgin ? 'Assisa is writing this in Pidgin…' : 'No Pidgin wording: Assisa asks this in English.'}</span>
                )}
              </p>
            )}
          </>
        )}
        {error && <p className="fq-error" role="alert">{error}</p>}
      </div>
      {canEdit && !editing && (
        <button type="button" className="fq-edit-btn" aria-label={`Change: ${def.label}`} data-tip={staff ? 'Needed, or remove' : 'Change the wording'} onClick={startEditing}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4.5 19.5h4l10-10a2.8 2.8 0 0 0-4-4l-10 10v4Z" />
            <path d="m13 7 4 4" />
          </svg>
        </button>
      )}
    </li>
  )
}
