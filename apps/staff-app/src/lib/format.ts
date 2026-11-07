import type { Status } from '../types.ts'

export const formatMoney = (value: string) => {
  const n = Number(value)
  return Number.isFinite(n) && value !== '' ? `₦${n.toLocaleString('en-NG', { maximumFractionDigits: 2 })}` : value
}

/** `2026-10-29` → `Thu 29 Oct 2026`. Parsed as a local date, not UTC. */
export const formatDate = (iso: string) => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return iso
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

export const formatTime = (ms: number) =>
  new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

export const formatDateTime = (ms: number) =>
  new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Status is always a word plus a colour, never colour alone (design system rule). */
export const STATUS: Record<Status, { label: string; hint: string }> = {
  draft: { label: 'Draft', hint: 'Not sent. Still being prepared with the customer.' },
  pending: { label: 'Pending', hint: 'Sent, but the bank system has not acknowledged it yet. Not submitted.' },
  submitted: { label: 'Submitted', hint: 'Acknowledged by the receiving system.' },
  rejected: { label: 'Rejected', hint: 'The receiving system declined it. See the reason.' },
  failed: { label: 'Failed', hint: 'Not sent. Safe to retry; it will not be duplicated.' },
  printed: { label: 'Printed', hint: 'Printed and signed, not yet submitted. Record the bank reference once logged.' },
}
