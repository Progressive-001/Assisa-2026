// Small words for the Forms pages: how many questions, what changed last, the one line under a form's
// name, and section titles in sentence case.
import type { FieldDef } from '../../types'
import type { FormRecord } from './formsApi'

/** Each status's chip tone (the chips are the requests list's: amber waits, green is live). */
export const FORM_TONE: Record<FormRecord['status'], string> = { draft: 'is-wait', published: 'is-good', retired: 'is-quiet' }

/** The questions Assisa asks the customer (staff fill in the rest). */
export const askedOf = (fields: FieldDef[]) => fields.filter((f) => f.route !== 'staff-only')

/** "1 question", "14 questions". */
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** The last thing that happened to a form, and when. */
export function lastChange(r: Pick<FormRecord, 'uploadedAt' | 'publishedAt' | 'retiredAt' | 'uploadedBy' | 'publishedBy'>): { what: string; at: number; by?: string } {
  if (r.retiredAt) return { what: 'Retired', at: r.retiredAt }
  if (r.publishedAt) return { what: 'Published', at: r.publishedAt, by: r.publishedBy?.name }
  return { what: 'Uploaded', at: r.uploadedAt, by: r.uploadedBy.name }
}

/** "11 Nov": the day alone, for a phone's one line. */
export const shortDay = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

/** "Assisa found 14 questions · 2 left out": what the reading came to, in one line. */
export function foundLine(asked: number, left: number) {
  return [`Assisa found ${count(asked, 'question')}`, ...(left ? [`${left} left out`] : [])].join(' · ')
}

/** Short words kept in capitals when a title is put in sentence case. */
const ACRONYMS = new Set(['ATM', 'BVN', 'ID', 'KYC', 'NIN', 'PIN', 'POS', 'SMS', 'TIN', 'USSD'])

/** "PERSONAL DETAILS" → "Personal details"; "BVN DETAILS" → "BVN details". Mixed case is kept. */
export function sentenceCase(title: string) {
  const t = title.trim()
  if (!/[A-Z]/.test(t) || t !== t.toUpperCase()) return t
  const words = t.toLowerCase().split(/(\s+)/)
  return words
    .map((w, i) => (ACRONYMS.has(w.toUpperCase()) ? w.toUpperCase() : i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join('')
}
