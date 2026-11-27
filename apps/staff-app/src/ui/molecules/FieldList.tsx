import { formOf } from '../../data/forms'
import { display, fieldState, sourceLabel } from '../../features/request/fields'
import type { AssistedRequest, FieldDef, FieldValue } from '../../types'

/** Where a value came from and where it stands, in a few quiet words. */
export function SourceChip({ value, def, request }: { value?: FieldValue; def: FieldDef; request?: Pick<AssistedRequest, 'version' | 'confirmedVersion'> }) {
  if (def.route === 'staff-only' && !value) return <span className="fl-src is-staff" title="Never shared with Assisa">Staff only</span>
  if (!value) return <span className="fl-src is-missing">Missing</span>
  return (
    <span className={`fl-src is-${value.source}`}>
      {sourceLabel(value.source)} · {fieldState(value, request)}
    </span>
  )
}

// Read-only view of every field with its source (PRD v1.2 §11, review and confirmation).
export default function FieldList({ request }: { request: AssistedRequest }) {
  return (
    <dl className="fl">
      {formOf(request).fields.map((def) => {
        const v = request.values[def.key]
        const shown = display(def, v)
        return (
          <div key={def.key} className={`fl-row${def.kind === 'longtext' ? ' is-long' : ''}`}>
            <dt>
              {def.label}
              {def.critical && (
                <span className="fl-crit" title="Critical: confirmed by the customer">
                  <span className="sr-only">(critical)</span>
                </span>
              )}
            </dt>
            <dd>
              <span className={shown ? 'fl-v' : 'fl-v is-empty'}>{shown || 'Not provided'}</span>
              <SourceChip value={v} def={def} request={request} />
            </dd>
          </div>
        )
      })}
    </dl>
  )
}
