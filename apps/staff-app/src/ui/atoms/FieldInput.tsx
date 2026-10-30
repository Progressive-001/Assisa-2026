import { todayIso } from '../../lib/format'
import type { FieldDef } from '../../types'

type Props = {
  def: FieldDef
  value: string
  onChange: (value: string) => void
  id: string
  /** Customer-facing screens use the large, light style. */
  large?: boolean
}

// One input for every field kind. Values are stored as plain strings:
// money as a number string, dates as YYYY-MM-DD.
export default function FieldInput({ def, value, onChange, id, large }: Props) {
  if (def.kind === 'choice' && def.options) {
    return (
      <div className={`choices${large ? ' choices-lg' : ''}`} role="radiogroup" aria-labelledby={`${id}-label`}>
        {def.options.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={value === option}
            className={`choice${value === option ? ' is-on' : ''}`}
            onClick={() => onChange(option)}
          >
            {option}
          </button>
        ))}
      </div>
    )
  }
  if (def.kind === 'longtext') {
    return <textarea id={id} className="input" rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
  }
  if (def.kind === 'money') {
    return (
      <div className="money">
        <span aria-hidden="true">₦</span>
        <input
          id={id}
          className="input"
          inputMode="decimal"
          value={value}
          placeholder="0"
          onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))}
        />
      </div>
    )
  }
  if (def.kind === 'date') {
    return <input id={id} className="input" type="date" value={value} max={todayIso()} onChange={(e) => onChange(e.target.value)} />
  }
  if (def.kind === 'account') {
    return (
      <input
        id={id}
        className="input input-account mono-in"
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        value={value}
        placeholder="10 digits"
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 10))}
      />
    )
  }
  if (def.kind === 'phone') {
    return <input id={id} className="input mono-in" type="tel" inputMode="tel" autoComplete="off" value={value} placeholder="0803 123 4567" onChange={(e) => onChange(e.target.value)} />
  }
  return <input id={id} className="input" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
}
