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

/** How the detail is said aloud in the branch. */
const privacy = (def: FieldDef) =>
  def.spoken === 'masked' ? 'Said only as the last 4 digits' : def.spoken === 'omit' ? 'Never said aloud: checked on screen' : undefined

type Props = {
  def: FieldDef
  n: number
  /** A draft: the wording can be changed, and the question removed. */
  editable: boolean
  onEdit: (edit: FormEdit) => Promise<string | undefined>
}

// One question on the form, as Assisa will ask it: what kind of answer, whether it's needed, how
// private it is, and the words she says (and the simpler words, if the customer is unsure).
export default function FormQuestionCard({ def, n, editable, onEdit }: Props) {
  const [editing, setEditing] = useState(false)
  const [question, setQuestion] = useState(def.question ?? '')
  const [simpler, setSimpler] = useState(def.simpler ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const staff = def.route === 'staff-only'
  const quiet = privacy(def)

  const run = async (edit: FormEdit) => {
    setBusy(true)
    setError(undefined)
    const wrong = await onEdit(edit)
    setBusy(false)
    if (wrong) setError(wrong)
    return !wrong
  }

  return (
    <li className={`fq${staff ? ' is-staff' : ''}`}>
      <span className="fq-n" aria-hidden="true">{n}</span>
      <div className="fq-body">
        <div className="fq-head">
          <h3>{def.label}</h3>
          <div className="fq-chips">
            <span className="fq-chip">{KIND[def.kind]}</span>
            <span className={`fq-chip${def.required ? ' is-needed' : ''}`}>{def.required ? 'Needed' : 'Optional'}</span>
            {quiet && <span className="fq-chip is-private">{quiet}</span>}
            {staff && <span className="fq-chip is-private">Staff fill in</span>}
          </div>
        </div>

        {staff ? (
          <p className="small muted">The staff member fills this in from the bank’s records. Assisa never asks the customer.</p>
        ) : editing ? (
          <form
            className="fq-edit"
            onSubmit={(e) => {
              e.preventDefault()
              void run({ key: def.key, question: question.trim(), simpler: simpler.trim() }).then((ok) => ok && setEditing(false))
            }}
          >
            <label>
              <span className="small">Assisa asks</span>
              <textarea value={question} onChange={(e) => setQuestion(e.target.value)} rows={2} maxLength={200} />
            </label>
            <label>
              <span className="small">If the customer is unsure</span>
              <textarea value={simpler} onChange={(e) => setSimpler(e.target.value)} rows={2} maxLength={200} />
            </label>
            <div className="fq-actions">
              <button type="submit" className="secondary small-btn" disabled={busy}>Save wording</button>
              <button type="button" className="ghost small-btn" disabled={busy} onClick={() => { setEditing(false); setQuestion(def.question ?? ''); setSimpler(def.simpler ?? ''); setError(undefined) }}>Cancel</button>
            </div>
          </form>
        ) : (
          <>
            <p className="fq-say"><span className="mono">ASSISA ASKS</span>“{def.question}”</p>
            {def.simpler && def.simpler !== def.question && <p className="small muted fq-simpler">If they’re unsure: “{def.simpler}”</p>}
            {def.options && (
              <ul className="fq-options" aria-label="Answers">
                {def.options.map((o) => <li key={o}>{o}</li>)}
              </ul>
            )}
            {def.hint && <p className="small muted">{def.hint}</p>}
          </>
        )}

        {editable && !editing && (
          <div className="fq-actions">
            {!staff && <button type="button" className="ghost small-btn" onClick={() => setEditing(true)}>Change wording</button>}
            {def.key !== 'customerName' && (
              <button type="button" className="ghost small-btn" disabled={busy} onClick={() => void run({ key: def.key, required: !def.required })}>
                {def.required ? 'Make optional' : 'Make needed'}
              </button>
            )}
            {def.key !== 'customerName' && <button type="button" className="ghost small-btn fq-remove" disabled={busy} onClick={() => void run({ key: def.key, remove: true })}>Remove</button>}
          </div>
        )}
        {error && <p className="small fq-error" role="alert">{error}</p>}
      </div>
    </li>
  )
}
