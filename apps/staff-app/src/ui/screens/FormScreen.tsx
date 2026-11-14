import { useEffect, useState } from 'react'
import { useStore } from '../../app/store'
import { editForm, FORM_STATUS, FormsError, publishForm, removeForm, retireForm, useForms, usePidginStatus, writePidgin } from '../../features/forms/formsApi'
import { askedOf, count, FORM_TONE, foundLine, sentenceCase } from '../../features/forms/formList'
import { needsPidgin, type FormEdit } from '../../features/forms/normalise'
import { formatDateTime } from '../../lib/format'
import type { AssistedRequest } from '../../types'
import FormMark from '../atoms/FormMark'
import Opening from '../atoms/Opening'
import BankForm from '../organisms/BankForm'
import FormQuestionCard from '../molecules/FormQuestionCard'
import PlaceEditor from '../molecules/PlaceEditor'

// One form, as Assisa set it up from the upload: a header with its one action (Publish), what she
// found in one line, what she left out and why, every question she will ask in the form's order, and
// the paper beside them (sticky on a wide screen, below on a narrow one).
export default function FormScreen({ id }: { id: string }) {
  const { session, forms, go, startRequest } = useStore()
  const record = forms.find((r) => r.form.id === id)
  const formsLoaded = useForms().loaded
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [confirmRemove, setConfirmRemove] = useState(false)
  // Publishing locks the form, and retiring ends it: neither can be undone, so each asks first.
  const [asking, setAsking] = useState<'publish' | 'retire'>()
  // The paper: the real pages as customers see them, or the printout.
  const [paper, setPaper] = useState<'pages' | 'print'>('pages')
  const pidgin = usePidginStatus(id)
  // Once a draft is read, its questions are written in Pidgin too, while staff check the English.
  // Once only: after a try that didn't work, staff choose to try again.
  const pidginFirst = !!session && record?.status === 'draft' && !record.pidgin && !pidgin && record.form.fields.some(needsPidgin)
  useEffect(() => {
    if (pidginFirst && session) void writePidgin(session, id)
  }, [pidginFirst, session, id])

  // Opened by its address (a reload): the forms are still on their way.
  if (!record && session && !formsLoaded) return <Opening what="form" />
  if (!record || !session) {
    return (
      <div className="rq-missing">
        <h1>Form not found</h1>
        <p className="muted">It may have been removed.</p>
        <button type="button" className="link" onClick={() => go({ name: 'forms' })}>← Forms</button>
      </div>
    )
  }
  const { form, status } = record
  const draft = status === 'draft'
  const asked = askedOf(form.fields)
  const staffOnly = form.fields.filter((f) => f.route === 'staff-only')
  const hasPages = !!form.pages?.length
  const showing = hasPages ? paper : 'print'
  // The questions on each page of the real form (page 1 first).
  const perPage = (form.pages ?? []).map((_, i) => form.fields.filter((f) => f.place?.page === i + 1).length)
  const sections = form.sections?.length ? form.sections : [{ title: 'Questions', keys: form.fields.map((f) => f.key) }]
  const numbers = new Map(form.fields.map((f, i) => [f.key, i + 1]))
  const writing = pidgin?.state === 'writing'
  const noPidgin = asked.filter(needsPidgin).length
  const st = FORM_STATUS[status]
  // The rest of what was found, after the one line.
  const more = [
    form.handwritten?.length ? `${form.handwritten.length} by hand at the counter` : '',
    staffOnly.length ? `${staffOnly.length} for staff` : '',
    form.identityRequired ? 'Bank identity check first' : '',
  ].filter(Boolean)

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

  // Where the form is: one quiet line under the summary.
  const where =
    draft ? 'Check the questions, then publish: staff can help customers with it straight away.'
    : status === 'published' ? `Published${record.publishedBy ? ` by ${record.publishedBy.name}` : ''}${record.publishedAt ? `, ${formatDateTime(record.publishedAt)}` : ''}. It can’t be changed now; upload it again for a new version.`
    : `Retired${record.retiredAt ? ` ${formatDateTime(record.retiredAt)}` : ''}. No new requests; requests already on it keep it.`

  return (
    <div className="fp">
      <button type="button" className="rq-back" onClick={() => go({ name: 'forms' })}>← Forms</button>

      <header className="fp-head">
        <FormMark status={status} />
        <div className="fp-title">
          <h1>{form.name}</h1>
          <p className="fp-meta">
            <span>{form.institution ?? 'Uploaded form'}</span>
            <span>Uploaded {formatDateTime(record.uploadedAt)}</span>
            <span className={`ib-chip ${FORM_TONE[status]}`} title={st.hint}><i aria-hidden="true" />{st.label}</span>
          </p>
        </div>
        <div className="fp-actions" role="group" aria-label={draft ? 'Publish' : 'This form'}>
          {draft && (
            confirmRemove ? (
              <button type="button" className="fp-remove is-asking" disabled={busy} onClick={() => void act(async () => { await removeForm(session, form.id); go({ name: 'forms' }) })}>
                Remove the draft
              </button>
            ) : (
              <button type="button" className="fp-icon-btn" disabled={busy} aria-label="Remove the draft" data-tip="Remove the draft" onClick={() => setConfirmRemove(true)}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5 7h14M10 7V5h4v2M7 7l1 12.5h8L17 7M10.5 11v5M13.5 11v5" />
                </svg>
              </button>
            )
          )}
          {draft &&
            (asking === 'publish' ? (
              <span className="fp-ask" role="group" aria-label="Publish this form?" onKeyDown={(e) => e.key === 'Escape' && setAsking(undefined)}>
                <span>Publish? It can’t be changed after.</span>
                <button type="button" className="primary" disabled={busy} autoFocus onClick={() => void act(() => publishForm(session, form.id)).then(() => setAsking(undefined))}>Yes, publish</button>
                <button type="button" className="ghost" disabled={busy} onClick={() => setAsking(undefined)}>Not yet</button>
              </span>
            ) : (
              <button type="button" className="primary" disabled={busy} onClick={() => setAsking('publish')}>Publish</button>
            ))}
          {status === 'published' &&
            (asking === 'retire' ? (
              <span className="fp-ask" role="group" aria-label="Retire this form?" onKeyDown={(e) => e.key === 'Escape' && setAsking(undefined)}>
                <span>Retire it? No new requests can use it.</span>
                <button type="button" className="fp-remove" disabled={busy} onClick={() => void act(() => retireForm(session, form.id)).then(() => setAsking(undefined))}>Yes, retire</button>
                <button type="button" className="ghost" disabled={busy} autoFocus onClick={() => setAsking(undefined)}>Keep it</button>
              </span>
            ) : (
              <>
                <button type="button" className="ghost" disabled={busy} onClick={() => setAsking('retire')}>Retire</button>
                <button type="button" className="primary" onClick={() => startRequest(form.id)}>Help a customer with it</button>
              </>
            ))}
        </div>
      </header>

      <div className="fp-summary">
        <p className="fp-found">
          <b>{foundLine(asked.length, record.left.length)}</b>
          {more.map((m) => <span key={m}>{m}</span>)}
        </p>
        <p className="fp-where">{where}</p>
        {error && <p className="fp-error" role="alert">{error}</p>}
      </div>

      {record.reading.practice && (
        <p className="fp-note" role="note"><b>Practice mode: this is the sample form, not your file.</b> To save credit, the file you chose wasn’t read. Assisa set up her own sample account opening form instead, by the same rules as a real upload. With practice mode off, your form is read and customers see your exact pages.</p>
      )}

      <div className="fp-body">
        <div className="fp-main">
          {(record.left.length > 0 || record.notes.length > 0) && (
            <section className="fp-left" aria-labelledby="fp-left-title">
              <h2 id="fp-left-title">Left out, on purpose</h2>
              {record.left.length > 0 && (
                <ul>
                  {record.left.map((l) => (
                    <li key={`${l.label}${l.why}`}><b>{l.label}:</b> {l.why}</li>
                  ))}
                </ul>
              )}
              {record.notes.length > 0 && (
                <ul className="fp-notes">
                  {record.notes.map((n) => <li key={n}>{n}</li>)}
                </ul>
              )}
            </section>
          )}

          <section className="fp-qs" aria-labelledby="fp-qs-title">
            <div className="fp-qs-head">
              <h2 id="fp-qs-title">The questions, in the form’s order</h2>
              {draft && <span>Point at a question to change it</span>}
            </div>
            {draft && writing && (
              <p className="fq-pcm-status" role="status"><span className="fm-spinner" aria-hidden="true" />Assisa is writing the questions in Pidgin, for customers who choose Pidgin. You can carry on checking meanwhile.</p>
            )}
            {draft && pidgin?.state === 'failed' && (
              <p className="fq-pcm-status is-failed" role="alert">
                <span>{pidgin.message} Until then, Assisa asks these questions in English.</span>
                <button type="button" className="ghost small-btn" onClick={() => void writePidgin(session, form.id)}>Try again</button>
              </p>
            )}
            {draft && !pidgin && record.pidgin && noPidgin > 0 && (
              <p className="fq-pcm-status">
                <span>{noPidgin === 1 ? 'One question has' : `${noPidgin} questions have`} no Pidgin wording yet: Assisa asks {noPidgin === 1 ? 'it' : 'them'} in English.</span>
                <button type="button" className="ghost small-btn" onClick={() => void writePidgin(session, form.id)}>Write the missing Pidgin</button>
              </p>
            )}
            {sections.map((s) => {
              const defs = s.keys.flatMap((k) => form.fields.filter((f) => f.key === k))
              return (
                <div key={s.title} className="fq-section">
                  <h3>
                    {sentenceCase(s.title)}
                    <span>{defs.length}</span>
                  </h3>
                  <ol className="fq-list">
                    {defs.map((def) => <FormQuestionCard key={def.key} def={def} n={numbers.get(def.key) ?? 0} editable={draft} onEdit={edit} writingPidgin={writing} />)}
                  </ol>
                </div>
              )
            })}
          </section>
        </div>

        <aside className="fp-paper" aria-labelledby="fp-paper-title">
          <div className="fp-paper-head">
            <h2 id="fp-paper-title">The paper</h2>
            {hasPages && (
              <div className="fp-seg" role="group" aria-label="Show">
                <button type="button" className={showing === 'pages' ? 'is-on' : ''} aria-pressed={showing === 'pages'} title="Your pages, with every answer’s box" onClick={() => setPaper('pages')}>As customers see it</button>
                <button type="button" className={showing === 'print' ? 'is-on' : ''} aria-pressed={showing === 'print'} title="What the customer signs at the end" onClick={() => setPaper('print')}>As it prints</button>
              </div>
            )}
          </div>
          {showing === 'pages' ? (
            <>
              <p className="fp-paper-hint">{draft ? 'Numbers match the questions; point at a box for its name. If a box isn’t on its line, drag it there.' : 'Numbers match the questions; point at a box for its name.'}</p>
              {!record.reading.practice && perPage.length > 0 && (
                // What was found on each page, so a page Assisa skipped shows at once.
                <p className={`fm-pages${perPage.includes(0) ? ' is-warn' : ''}`}>
                  <b>{perPage.length === 1 ? 'One page' : `${perPage.length} pages`} read.</b>{' '}
                  {perPage.map((n, i) => `Page ${i + 1}: ${count(n, 'question')}`).join(' · ')}
                  {perPage.includes(0) && ` · Nothing was found on page ${perPage.flatMap((n, i) => (n ? [] : [i + 1])).join(', ')}: check it, and upload the form again if it has boxes to fill.`}
                </p>
              )}
              <PlaceEditor form={form} editable={draft} onPlace={(key, place) => edit({ key, place })} />
            </>
          ) : (
            <>
              {hasPages ? (
                <p className="fp-paper-hint">What the customer signs at the end.</p>
              ) : (
                <p className="fp-paper-hint is-warn"><b>Shown in Assisa’s layout.</b> This form was a Word document, which has no pages to show. To show customers your real form, upload it as a PDF or as photos of the pages instead.</p>
              )}
              <div className="fp-print"><BankForm request={preview} mode="print" /></div>
            </>
          )}
        </aside>
      </div>
    </div>
  )
}
