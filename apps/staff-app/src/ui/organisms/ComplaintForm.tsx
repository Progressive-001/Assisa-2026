import { useState, type ReactNode } from 'react'
import { fieldDef } from '../../data/workflow'
import { display, needsCheck } from '../../features/request/fields'
import { formatDateTime } from '../../lib/format'
import type { AssistedRequest } from '../../types'
import EditField from '../molecules/EditField'

// The bank's complaint form, laid out like the paper original, in the sections Nigerian banks
// and the CBN ask for: customer details, complaint details, resolution, declaration, bank use.
// On screen it fills in live as the customer talks (and staff can correct any box);
// printed, it is the same form for the customer to sign.

type Props = {
  request: AssistedRequest
  mode: 'live' | 'print'
  onEdit?: (key: string, value: string) => void
}

export default function ComplaintForm({ request, mode, onEdit }: Props) {
  const [editing, setEditing] = useState<string | null>(null)
  const live = mode === 'live'
  const canEdit = live && !!onEdit && request.status === 'draft'
  const asked = request.phase === 'ask' ? request.asking?.key : undefined
  // While Assisa reads the customer's latest message, the box it's about to fill shimmers:
  // the box she asked about, the name, or the description while the customer tells what happened.
  const next = request.phase === 'name' ? 'customerName' : request.phase === 'story' ? 'description' : undefined
  const filling = live && request.pending ? (asked ?? next) : undefined
  const confirmed = request.confirmedVersion !== null && request.confirmedVersion === request.version
  const printed = [...request.audit].reverse().find((e) => e.action === 'Printed the form' || e.action === 'Reprinted the form')

  const stateOf = (key: string) => {
    const v = request.values[key]
    return [
      key === asked ? 'is-asked' : '',
      key === filling ? 'is-filling' : '',
      needsCheck(fieldDef(key), v) ? 'is-check' : '',
      live && v?.source === 'ai-inferred' && !v.checked ? 'is-ai' : '',
      !v?.value && !v?.skipped ? 'is-empty' : '',
    ]
      .filter(Boolean)
      .join(' ')
  }

  /** One labelled box with its value; click to correct it on screen. */
  const box = (k: string, wide = false, tall = false) => {
    const def = fieldDef(k)
    const v = request.values[k]
    return (
      <div className={`cf-box ${wide ? 'cf-wide' : ''} ${stateOf(k)}`}>
        <span className="cf-label">
          {def.label}
          {!def.required && <em> (optional)</em>}
          {live && v?.source === 'ai-inferred' && !v.checked && <i className="cf-ai" title={`Understood from the customer's words, ${Math.round((v.confidence ?? 1) * 100)}% sure`}>Assisa</i>}
        </span>
        {editing === k ? (
          <EditField
            def={def}
            id={`cf-${k}`}
            value={v?.value ?? ''}
            onCommit={(value) => {
              onEdit?.(k, value)
              setEditing(null)
            }}
          />
        ) : canEdit ? (
          <button key={display(def, v)} type="button" className={`cf-value${tall ? ' cf-tall' : ''}${live && v?.value ? ' cf-pop' : ''}`} onClick={() => setEditing(k)} title="Correct this">
            {display(def, v) || (k === asked ? 'Asking now…' : '')}
          </button>
        ) : (
          <span key={display(def, v)} className={`cf-value${tall ? ' cf-tall' : ''}${live && v?.value ? ' cf-pop' : ''}`}>{display(def, v)}</span>
        )}
      </div>
    )
  }

  /** Tick boxes, like the paper form. Staff can tick a different one on screen. */
  const ticks = (k: string) => {
    const def = fieldDef(k)
    const current = request.values[k]?.value
    return (
      <div className={`cf-box cf-wide ${stateOf(k)}`}>
        <span className="cf-label">
          {def.label}
          {live && request.values[k]?.source === 'ai-inferred' && !request.values[k]?.checked && <i className="cf-ai">Assisa</i>}
        </span>
        <div className="cf-ticks" role={canEdit ? 'radiogroup' : undefined} aria-label={def.label}>
          {def.options?.map((option) =>
            canEdit ? (
              <button key={option} type="button" role="radio" aria-checked={current === option} className={`cf-tick${current === option ? ' is-on' : ''}`} onClick={() => current !== option && onEdit?.(k, option)}>
                <i aria-hidden="true" />{option}
              </button>
            ) : (
              <span key={`${option}${current === option}`} className={`cf-tick${current === option ? ' is-on' : ''}${live && current === option ? ' cf-pop' : ''}`}><i aria-hidden="true" />{option}</span>
            ),
          )}
        </div>
      </div>
    )
  }

  const section = (title: string, children: ReactNode) => (
    <section className="cf-section">
      <h3>{title}</h3>
      <div className="cf-grid">{children}</div>
    </section>
  )

  return (
    <article className={`cf cf-${mode}`} aria-label="Customer complaint form">
      <header className="cf-head">
        <div>
          <p className="cf-bank">Sandbox Bank Plc <span>(synthetic)</span></p>
          <h2>Customer complaint form</h2>
          <p className="cf-sub">Transaction complaint · {request.branch}</p>
        </div>
        <div className="cf-ref">
          <span>Bank reference</span>
          <b>{request.reference ?? ''}</b>
          <small>For bank use</small>
        </div>
      </header>

      {section('A. Customer details', <>
        {box('customerName', true)}
        {box('accountNumber')}
        {box('phone')}
        {box('email', true)}
        {box('address', true)}
      </>)}

      {section('B. Complaint details', <>
        {ticks('complaintType')}
        {box('txnDate')}
        {box('amount')}
        {ticks('txnType')}
        {ticks('channel')}
        {box('txnRef', true)}
        {box('description', true, true)}
      </>)}

      {section('C. What the customer would like', ticks('resolution'))}

      <section className="cf-section">
        <h3>D. Declaration</h3>
        <p className="cf-declare">I confirm that the information above is correct.</p>
        {live ? (
          <p className={`cf-confirm${confirmed ? ' is-on' : ''}`}>
            {confirmed ? `✓ Confirmed by the customer on screen (version ${request.confirmedVersion})` : 'Not yet confirmed by the customer'}
          </p>
        ) : (
          <div className="cf-sign">
            <div><span /> Customer signature</div>
            <div><span /> Date</div>
          </div>
        )}
      </section>

      <section className="cf-section cf-bankuse">
        <h3>For bank use</h3>
        <div className="cf-grid">
          <div className="cf-box"><span className="cf-label">Received by</span><span className="cf-value">{request.staffName}</span></div>
          <div className="cf-box">
            <span className="cf-label">Identity check</span>
            <span className="cf-value">{request.identity.state === 'verified' ? `Verified · ${request.identity.ref ?? ''}` : request.identity.state === 'not-checked' ? '' : 'Not verified'}</span>
          </div>
          {!live && <div className="cf-box cf-wide"><span className="cf-label">Staff signature</span><span className="cf-value" /></div>}
        </div>
      </section>

      <footer className="cf-foot">
        Prepared with Assisa · {confirmed ? `confirmed by customer (version ${request.confirmedVersion})` : 'not yet confirmed'}
        {!live && ` · ${printed ? `${printed.action === 'Reprinted the form' ? 'Reprinted' : 'Printed'} ${formatDateTime(printed.at)}` : 'Preview, not printed'}`} · Draft ID {request.id}
        <br />
        PROTOTYPE: synthetic data. Not a real bank form.
      </footer>
    </article>
  )
}
