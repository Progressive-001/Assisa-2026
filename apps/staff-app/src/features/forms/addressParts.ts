// One answer, several boxes: an address said whole ("12 Allen Avenue, Ikeja, Lagos") on a form that
// has boxes of its own for the city and the state. A person filling it in writes the street on the
// address line, Ikeja on the city line and Lagos on the state line, and never asks "What is your
// city?" after being told it (seen on /try, 27 Nov 2026, on an uploaded order form).
//
// Only what is plainly there is taken: the last part must be one of Nigeria's states (or Abuja), and
// the city is the part just before it, when the address has a street before that.
import type { FieldDef, Workflow } from '../../types.ts'

const STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'Gombe', 'Imo', 'Jigawa',
  'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara',
  'FCT', 'Abuja', 'Federal Capital Territory',
]
const plain = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, ' ').trim()
const KNOWN = new Map(STATES.map((s) => [plain(s), s]))

/** The state named, as it is usually written ("Lagos State" → "Lagos"), or nothing. */
function stateIn(part: string): string | undefined {
  const p = plain(part).replace(/\bstate\b/g, '').trim()
  return KNOWN.get(p)
}

/** The form's own box for the customer's city or town, and for their state (never a state of origin). */
const CITY = /^(city|town|city\s*\/\s*town|town\s*\/\s*city|city or town)$/i
const STATE = /^(state|state of residence|residential state)$/i
const boxFor = (form: Workflow, re: RegExp): FieldDef | undefined => form.fields.find((f) => f.route !== 'staff-only' && f.kind === 'text' && re.test(f.label.trim()))

export type AddressParts = { street: string; city?: { key: string; value: string }; state?: { key: string; value: string } }

/**
 * The address split for a form with its own city and state boxes: the street for the address line,
 * and the city and state for theirs, each only if that box is still empty. Nothing when the form
 * has no such boxes, or the address doesn't plainly end in a state.
 */
export function addressParts(form: Workflow, address: string, filled: (key: string) => boolean): AddressParts | undefined {
  const cityBox = boxFor(form, CITY)
  const stateBox = boxFor(form, STATE)
  if (!cityBox && !stateBox) return undefined
  const parts = address.split(',').map((p) => p.trim()).filter(Boolean)
  if (parts.length < 2) return undefined
  const state = stateIn(parts[parts.length - 1])
  if (!state) return undefined
  // A city before the state, after a street: "12 Allen Avenue, Ikeja, Lagos".
  const cityPart = parts.length >= 3 && !/\d/.test(parts[parts.length - 2]) ? parts[parts.length - 2] : undefined
  const out: AddressParts = { street: address }
  const kept = [...parts]
  if (stateBox && !filled(stateBox.key)) {
    out.state = { key: stateBox.key, value: state }
    kept.pop()
    if (cityBox && cityPart && !filled(cityBox.key)) {
      out.city = { key: cityBox.key, value: cityPart }
      kept.pop()
    }
  } else if (cityBox && cityPart && !filled(cityBox.key) && !stateBox) {
    // A city box but no state box: the city goes in its box, and the state stays with the street.
    out.city = { key: cityBox.key, value: cityPart }
    kept.splice(kept.length - 2, 1)
  }
  if (!out.city && !out.state) return undefined
  out.street = kept.join(', ')
  return out
}
