import { useState } from 'react'
import type { FieldDef } from '../../types'
import FieldInput from '../atoms/FieldInput'

type Props = {
  def: FieldDef
  value: string
  onCommit: (value: string) => void
  id: string
  large?: boolean
}

const valid = (def: FieldDef, value: string) => {
  if (def.kind === 'account') return /^\d{10}$/.test(value)
  if (def.kind === 'phone') return /^(\+?234|0)[789][01]\d{8}$/.test(value.replace(/[\s-]/g, ''))
  if (def.kind === 'money') return Number(value) > 0
  return value.trim() !== ''
}

// Edits locally, then saves once: a tap for choices, Save/Enter/leaving the field for the rest.
// One saved change is one audit entry, not one per keystroke.
export default function EditField({ def, value, onCommit, id, large }: Props) {
  const [draft, setDraft] = useState(value)
  const [synced, setSynced] = useState(value)
  // Follow outside changes (e.g. a new "understand" pass) while not being edited.
  if (value !== synced) {
    setSynced(value)
    setDraft(value)
  }

  const commit = (next = draft) => {
    if (next !== value && valid(def, next)) onCommit(next)
  }

  if (def.kind === 'choice') {
    return <FieldInput def={def} id={id} value={value} large={large} onChange={(next) => next !== value && onCommit(next)} />
  }

  const dirty = draft !== value
  return (
    <div
      className="edit"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) commit()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && def.kind !== 'longtext') commit()
      }}
    >
      <FieldInput def={def} id={id} value={draft} large={large} onChange={setDraft} />
      {dirty && (
        <button type="button" className="secondary small-btn" onClick={() => commit()} disabled={!valid(def, draft)}>
          Save
        </button>
      )}
    </div>
  )
}
