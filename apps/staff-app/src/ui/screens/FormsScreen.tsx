import { useStore } from '../../app/store'
import { WORKFLOW } from '../../data/workflow'
import { FORM_STATUS, type FormRecord } from '../../features/forms/formsApi'
import { formatDateTime } from '../../lib/format'
import ArrowIcon from '../atoms/ArrowIcon'
import FormUpload from '../molecules/FormUpload'

const asked = (r: FormRecord) => r.form.fields.filter((f) => f.route !== 'staff-only').length

// The institution's forms: upload a blank one for Assisa to read, and see the ones set up.
export default function FormsScreen() {
  const { session, forms, go } = useStore()
  const drafts = forms.filter((r) => r.status === 'draft').length

  return (
    <>
      <header className="top">
        <div>
          <p className="mono">{session?.branch.toUpperCase()} · FORMS</p>
          <h1>Forms</h1>
          <p className="muted">Any blank form your customers fill in, set up for Assisa to fill in with them by talking.</p>
        </div>
      </header>

      <FormUpload onRead={(record) => go({ name: 'form', id: record.form.id })} />

      <section className="panel">
        <div className="panel-head">
          <h2>Your forms</h2>
          {drafts > 0 && <span className="small muted">{drafts === 1 ? 'One draft to check' : `${drafts} drafts to check`}</span>}
        </div>
        <ul className="fm-list">
          <li>
            <div className="fm-row is-built-in">
              <div>
                <b>Transaction complaint</b>
                <span className="small muted">{WORKFLOW.fields.length} details · the customer explains what happened first</span>
              </div>
              <span className="badge fm-st-builtin"><i />Built in</span>
            </div>
          </li>
          {forms.map((r) => (
            <li key={r.form.id}>
              <button type="button" className="fm-row" onClick={() => go({ name: 'form', id: r.form.id })}>
                <div>
                  <b>{r.form.name}</b>
                  <span className="small muted">
                    {asked(r)} questions{r.form.handwritten?.length ? ` · ${r.form.handwritten.length} by hand at the counter` : ''} · uploaded by {r.uploadedBy.name}, {formatDateTime(r.uploadedAt)}
                    {r.reading.practice && ' · practice'}
                  </span>
                </div>
                <span className={`badge fm-st-${r.status}`} title={FORM_STATUS[r.status].hint}><i />{FORM_STATUS[r.status].label}</span>
                <ArrowIcon />
              </button>
            </li>
          ))}
        </ul>
        {!forms.length && <p className="muted small fm-empty">Forms you upload appear here. Try one: any blank form, even a photo taken on a phone.</p>}
      </section>
    </>
  )
}
