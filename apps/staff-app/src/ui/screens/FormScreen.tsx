import { useEffect, useState } from 'react'
import { useStore } from '../../app/store'
import { editForm, FORM_STATUS, FormsError, publishForm, removeForm, retireForm, usePidginStatus, writePidgin } from '../../features/forms/formsApi'
import { needsPidgin, type FormEdit } from '../../features/forms/normalise'
import { formatDateTime } from '../../lib/format'
import type { AssistedRequest } from '../../types'
import BankForm from '../organisms/BankForm'
import FormQuestionCard from '../molecules/FormQuestionCard'
import PlaceEditor from '../molecules/PlaceEditor'

// One form, as Assisa set it up from the upload: every question she will ask, in the form's order;
// what she left out, and why; the paper form; and, for a draft, one button to publish it.
export default function FormScreen({ id }: { id: string }) {
  const { session, forms, go, startRequest } = useStore()
  const record = forms.find((r) => r.form.id === id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [confirmRemove, setConfirmRemove] = useState(false)
  const pidgin = usePidginStatus(id)
  // Once a draft is read, its questions are written in Pidgin too, while staff check the English.
  // Once only: after a try that didn't work, staff choose to try again.
  const pidginFirst = !!session && record?.status === 'draft' && !record.pidgin && !pidgin && record.form.fields.some(needsPidgin)
  useEffect(() => {
    if (pidginFirst && session) void writePidgin(session, id)
  }, [pidginFirst, session, id])

  if (!record || !session) {
    return (
      <div className="panel">
        <h2>Form not found</h2>
        <p className="muted">It may have been removed.</p>
        <button type="button" className="link" onClick={() => go({ name: 'forms' })}>← Back to forms</button>
      </div>
    )
  }
  const { form, status } = record
  const draft = status === 'draft'
  const asked = form.fields.filter((f) => f.route !== 'staff-only')
  const staffOnly = form.fields.filter((f) => f.route === 'staff-only')
  // The questions on each page of the real form (page 1 first).
  const perPage = (form.pages ?? []).map((_, i) => form.fields.filter((f) => f.place?.page === i + 1).length)
  const sections = form.sections?.length ? form.sections : [{ title: 'Questions', keys: form.fields.map((f) => f.key) }]
  const numbers = new Map(form.fields.map((f, i) => [f.key, i + 1]))
  const writing = pidgin?.state === 'writing'
  const noPidgin = asked.filter(needsPidgin).length

  const act = async (run: () => Promise<unknown>) => {
    setBusy(true)
    setError(undefined)
    try {
      await run()
    } catch (e) {
      setError(e instanceof FormsError ? e.message : 'That didn’t work. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  const edit = async (change: FormEdit): Promise<string | undefined> => {
    try {
      await editForm(session, form.id, change)
      return undefined
    } catch (e) {
      return e instanceof FormsError ? e.message : 'That didn’t work. Please try again.'
    }
  }
  // The paper form, empty, as it will print.
  const preview = {
    id: 'AR-PREVIEW', workflowId: form.id, branch: session.branch, staffName: session.name, createdAt: record.uploadedAt, status: 'draft', phase: 'greet', asking: null, chat: [],
    notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'print', idempotencyKey: 'preview', audit: [],
  } as AssistedRequest

  return (
    <>
      <button type="button" className="link back" onClick={() => go({ name: 'forms' })}>← Forms</button>
      <header className="top">
        <div>
          <p className="mono">{(form.institution ?? 'Uploaded form').toUpperCase()} · UPLOADED {formatDateTime(record.uploadedAt).toUpperCase()}</p>
          <h1>{form.name}</h1>
          <p className="muted">{form.summary}</p>
        </div>
        <span className={`badge fm-st-${status}`} title={FORM_STATUS[status].hint}><i />{FORM_STATUS[status].label}</span>
      </header>

      {record.reading.practice && (
        <p className="alert alert-warn small" role="note"><span><b>Practice mode: this is the sample form, not your file.</b> To save credit, the file you chose wasn’t read. Assisa set up her own sample account opening form instead, by the same rules as a real upload. With practice mode off, your form is read and customers see your exact pages.</span></p>
      )}

      <section className="fm-facts" aria-label="This form at a glance">
        <div><strong>{asked.length}</strong><span>questions Assisa asks</span></div>
        <div><strong>{form.handwritten?.length ?? 0}</strong><span>filled in by hand at the counter</span></div>
        <div><strong>{staffOnly.length}</strong><span>filled in by the staff member</span></div>
        <div><strong>{form.identityRequired ? 'Yes' : 'No'}</strong><span>bank identity check first</span></div>
      </section>

      {!record.reading.practice && (form.pages?.length ?? 0) > 0 && (
        // What was found on each page, so a page Assisa skipped shows at once.
        <p className={`small fm-pages${perPage.includes(0) ? ' is-warn' : ''}`}>
          <b>{form.pages!.length === 1 ? 'One page' : `${form.pages!.length} pages`} read.</b>{' '}
          {perPage.map((n, i) => `Page ${i + 1}: ${n === 1 ? '1 question' : `${n} questions`}`).join(' · ')}
          {perPage.includes(0) && ` · Nothing was found on page ${perPage.flatMap((n, i) => (n ? [] : [i + 1])).join(', ')}: check it, and upload the form again if it has boxes to fill.`}
        </p>
      )}

      {(record.left.length > 0 || record.notes.length > 0) && (
        <section className="panel fm-left">
          <h2>Left out, on purpose</h2>
          {record.left.length > 0 && (
            <ul>
              {record.left.map((l) => (
                <li key={`${l.label}${l.why}`}><b>{l.label}</b> <span className="muted">{l.why}</span></li>
              ))}
            </ul>
          )}
          {record.notes.length > 0 && (
            <ul className="fm-notes">
              {record.notes.map((n) => <li key={n} className="small muted">{n}</li>)}
            </ul>
          )}
        </section>
      )}

      {form.pages?.length ? (
        <section className="panel">
          <div className="panel-head">
            <h2>Your form, as customers see it</h2>
            <span className="small muted">{draft ? 'Numbers match the questions below; point at a box for its name. If a box isn’t on its line, drag it there.' : 'Numbers match the questions below; point at a box for its name.'}</span>
          </div>
          <PlaceEditor form={form} editable={draft} onPlace={(key, place) => edit({ key, place })} />
        </section>
      ) : (
        <p className="alert alert-warn small" role="note">
          <span><b>Shown in Assisa’s layout.</b> This form was a Word document, which has no pages to show. To show customers your real form, upload it as a PDF or as photos of the pages instead.</span>
        </p>
      )}

      <section className="panel">
        <div className="panel-head">
          <h2>The questions, in the form’s order</h2>
          {draft && <span className="small muted">Change any wording before you publish</span>}
        </div>
        {draft && writing && (
          <p className="small muted fq-pcm-status" role="status"><span className="fm-spinner" aria-hidden="true" />Assisa is writing the questions in Pidgin, for customers who choose Pidgin. You can carry on checking meanwhile.</p>
        )}
        {draft && pidgin?.state === 'failed' && (
          <p className="small fq-pcm-status is-failed" role="alert">
            <span>{pidgin.message} Until then, Assisa asks these questions in English.</span>
            <button type="button" className="ghost small-btn" onClick={() => void writePidgin(session, form.id)}>Try again</button>
          </p>
        )}
        {draft && !pidgin && record.pidgin && noPidgin > 0 && (
          <p className="small muted fq-pcm-status">
            <span>{noPidgin === 1 ? 'One question has' : `${noPidgin} questions have`} no Pidgin wording yet: Assisa asks {noPidgin === 1 ? 'it' : 'them'} in English.</span>
            <button type="button" className="ghost small-btn" onClick={() => void writePidgin(session, form.id)}>Write the missing Pidgin</button>
          </p>
        )}
        {sections.map((s) => (
          <div key={s.title} className="fq-section">
            <h3 className="mono">{s.title.toUpperCase()}</h3>
            <ol className="fq-list">
              {s.keys.map((k) => {
                const def = form.fields.find((f) => f.key === k)
                return def ? <FormQuestionCard key={k} def={def} n={numbers.get(k) ?? 0} editable={draft} onEdit={edit} writingPidgin={writing} /> : null
              })}
            </ol>
          </div>
        ))}
      </section>

      <details className="panel fm-paper">
        <summary><h2>The printed form</h2><span className="small muted">What the customer signs at the end</span></summary>
        <div className="fm-paper-page"><BankForm request={preview} mode="print" /></div>
      </details>

      <div className="fm-bar" role="region" aria-label="Publish">
        {error && <p className="small fq-error" role="alert">{error}</p>}
        {draft && (
          <>
            <p className="small">Check the questions, then publish. Staff can then help customers with this form straight away.</p>
            <div className="fm-bar-actions">
              <button type="button" className="ghost small-btn" disabled={busy} onClick={() => (confirmRemove ? void act(async () => { await removeForm(session, form.id); go({ name: 'forms' }) }) : setConfirmRemove(true))}>
                {confirmRemove ? 'Remove the draft' : 'Remove'}
              </button>
              <button type="button" className="primary" disabled={busy} onClick={() => void act(() => publishForm(session, form.id))}>Publish</button>
            </div>
          </>
        )}
        {status === 'published' && (
          <>
            <p className="small">Published{record.publishedBy ? ` by ${record.publishedBy.name}` : ''}{record.publishedAt ? `, ${formatDateTime(record.publishedAt)}` : ''}. It can’t be changed now; upload it again for a new version.</p>
            <div className="fm-bar-actions">
              <button type="button" className="ghost small-btn" disabled={busy} onClick={() => void act(() => retireForm(session, form.id))}>Retire</button>
              <button type="button" className="primary" onClick={() => startRequest(form.id)}>Help a customer with it</button>
            </div>
          </>
        )}
        {status === 'retired' && <p className="small">Retired{record.retiredAt ? ` ${formatDateTime(record.retiredAt)}` : ''}. No new requests; requests already on it keep it.</p>}
      </div>
    </>
  )
}
