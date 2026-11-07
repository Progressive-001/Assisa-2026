import { formOf } from '../../data/forms'
import { display, sourceLabel } from '../../features/request/fields'
import type { AssistedRequest, FieldDef, FieldValue } from '../../types'

export function SourceChip({ value, def }: { value?: FieldValue; def: FieldDef }) {
  if (def.route === 'staff-only' && !value) return <span className="src src-staff">Staff only · never shared with Assisa</span>
  if (!value) return <span className="src src-missing">Missing</span>
  const pct = value.confidence !== undefined ? ` · ${Math.round(value.confidence * 100)}%` : ''
  return (
    <span className={`src src-${value.source}`}>
      {sourceLabel(value.source)}
      {value.source === 'ai-inferred' && pct}
      {value.checked && ' · checked'}
    </span>
  )
}

// Read-only view of every field with its source (PRD v1.2 §11, review and confirmation).
export default function FieldList({ request }: { request: AssistedRequest }) {
  return (
    <dl className="fields">
      {formOf(request).fields.map((def) => {
        const v = request.values[def.key]
        return (
          <div key={def.key} className="f-row">
            <dt>{def.label}{def.critical && <span className="crit" title="Critical field: confirmed by the customer">Critical</span>}</dt>
            <dd>
              <span className={def.kind === 'longtext' ? 'f-long' : ''}>{display(def, v) || <span className="muted">Not provided</span>}</span>
              <SourceChip value={v} def={def} />
            </dd>
          </div>
        )
      })}
    </dl>
  )
}
