import { useStore } from '../../app/store'
import { WORKFLOW } from '../../data/workflow'
import { FORM_STATUS, type FormRecord } from '../../features/forms/formsApi'
import { askedOf, count, FORM_TONE as TONE, lastChange, shortDay } from '../../features/forms/formList'
import { formatDateTime } from '../../lib/format'
import FormMark from '../atoms/FormMark'
import FormUpload from '../molecules/FormUpload'

// The institution's forms: upload a blank one for Assisa to read, and every form set up, one row each.
export default function FormsScreen() {
  const { forms, go } = useStore()
  const drafts = forms.filter((r) => r.status === 'draft').length
  const open = (r: FormRecord) => go({ name: 'form', id: r.form.id })

  return (
    <div className="fo-page">
      {/* The top bar names the page. */}
      <h1 className="sr-only">Forms</h1>

      <FormUpload onRead={(record) => go({ name: 'form', id: record.form.id })} />

      <section className="fo" aria-labelledby="fo-title">
        <div className="fo-head">
          <h2 id="fo-title">Your forms</h2>
          <span className="fo-count">{forms.length + 1}</span>
          {drafts > 0 && <span className="fo-drafts">{drafts === 1 ? 'One draft to check' : `${drafts} drafts to check`}</span>}
        </div>

        <div className="fo-surface">
          <div className="fo-row fo-headings" aria-hidden="true">
            <span className="fo-name">Form</span>
            <span className="fo-qs">Questions</span>
            <span className="fo-st">Status</span>
            <span className="fo-when">Last change</span>
            <span className="fo-act" />
          </div>
          <ul className="fo-list">
            <li className="fo-row is-built-in">
              <FormMark />
              <span className="fo-name">
                <b>Transaction complaint</b>
                <small>The customer explains what happened first</small>
              </span>
              <span className="fo-qs">{count(WORKFLOW.fields.length, 'detail')}</span>
              <span className="fo-st">
                <span className="ib-chip is-quiet" title="Comes with Assisa: always ready"><i aria-hidden="true" />Built in</span>
              </span>
              <span className="fo-when">Always ready</span>
              <span className="fo-act" />
              <span className="fo-line">{count(WORKFLOW.fields.length, 'detail')} · Built in</span>
            </li>
            {forms.map((r) => {
              const asked = askedOf(r.form.fields).length
              const last = lastChange(r)
              const status = FORM_STATUS[r.status]
              const where = [r.form.institution, r.reading.practice ? 'Practice' : ''].filter(Boolean).join(' · ')
              return (
                // The whole row opens the form; its button is the way in by keyboard.
                <li key={r.form.id} className={`fo-row is-${r.status}`} onClick={() => open(r)}>
                  <FormMark status={r.status} />
                  <span className="fo-name">
                    <b>{r.form.name}</b>
                    <small>{where || 'Uploaded form'}</small>
                  </span>
                  <span className="fo-qs">
                    {count(asked, 'question')}
                    {!!r.form.handwritten?.length && <small>{r.form.handwritten.length} by hand</small>}
                  </span>
                  <span className="fo-st">
                    <span className={`ib-chip ${TONE[r.status]}`} title={status.hint}><i aria-hidden="true" />{status.label}</span>
                  </span>
                  <span className="fo-when" title={last.by ? `${last.what} by ${last.by}` : last.what}>
                    {last.what} {formatDateTime(last.at)}
                  </span>
                  <span className="fo-act">
                    <button
                      type="button"
                      className={r.status === 'draft' ? 'secondary small-btn is-continue' : 'ghost small-btn'}
                      aria-label={`${r.status === 'draft' ? 'Continue' : 'Open'}: ${r.form.name}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        open(r)
                      }}
                    >
                      {r.status === 'draft' ? 'Continue' : 'Open'}
                    </button>
                  </span>
                  {/* Phones: one line under the name, in place of the columns. */}
                  <span className="fo-line">
                    <span className={`ib-chip ${TONE[r.status]}`}><i aria-hidden="true" />{status.label}</span>
                    {count(asked, 'question')} · {shortDay(last.at)}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
        {!forms.length && <p className="fo-empty">Forms you upload appear here, ready to check and publish.</p>}
      </section>
    </div>
  )
}
