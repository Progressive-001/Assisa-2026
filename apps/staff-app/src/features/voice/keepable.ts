import type { AssistedRequest } from '../../types'

// Standard lines (the greeting, the questions) are saved on the laptop so their audio isn't paid
// for twice. Nothing personal may be saved that way.

/** A message holds no personal details (no numbers, none of the customer's answers), so its audio may be kept. */
export function keepable(text: string, request: Pick<AssistedRequest, 'values'>) {
  if (/\d/.test(text)) return false
  // Something spelled out letter by letter ("A, D, E, …") is a customer's detail.
  if (/\b[A-Z], [A-Z0-9], [A-Z0-9]\b/.test(text)) return false
  const lower = text.toLowerCase()
  if (Object.values(request.values).some((v) => v?.value && v.value.length >= 3 && lower.includes(v.value.toLowerCase()))) return false
  // Any single part of a name, email or address ("Nice to meet you, Emmanuel") is personal too.
  const words = (key: string) => (request.values[key]?.value ?? '').toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length >= 3)
  const personal = [...words('customerName'), ...words('email'), ...words('address')]
  return !personal.some((w) => new RegExp(`(^|[^\\p{L}])${w}($|[^\\p{L}])`, 'u').test(lower))
}
