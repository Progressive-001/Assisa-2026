// Turn what the assistant writes into what it should say aloud, the way a person reads it.
// Speech engines read "09020445004" as "nine billion…"; people read phone numbers, account
// numbers and references digit by digit, in small groups with a pause between them.

/** Split a run of digits into the groups people say: phone 4-3-4, account 3-3-4, others in threes. */
function groups(digits: string): string[] {
  if (digits.length === 11) return [digits.slice(0, 4), digits.slice(4, 7), digits.slice(7)]
  if (digits.length === 10) return [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6)]
  const out: string[] = []
  for (let i = 0; i < digits.length; i += 3) out.push(digits.slice(i, i + 3))
  // Avoid a lonely last digit: "234 567 8" → "234 5678".
  if (out.length > 1 && out[out.length - 1].length === 1) {
    const last = out.pop()!
    out[out.length - 1] += last
  }
  return out
}

/** "0902 044 5004" → "0 9 0 2, 0 4 4, 5 0 0 4": one digit at a time, a short pause between groups. */
export function spellDigits(run: string): string {
  const written = run.trim().split(/[\s-]+/).filter(Boolean)
  // Keep the customer's own grouping when it was written with spaces; otherwise group it.
  const parts = written.length > 1 ? written : groups(run.replace(/\D/g, ''))
  return parts.map((g) => g.split('').join(' ')).join(', ')
}

const DAYS: Record<string, string> = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' }
const MONTHS: Record<string, string> = {
  Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', May: 'May', Jun: 'June',
  Jul: 'July', Aug: 'August', Sep: 'September', Sept: 'September', Oct: 'October', Nov: 'November', Dec: 'December',
}

export function speakable(text: string): string {
  return (
    text
      // Email addresses as people say them: "adaeze at gmail dot com".
      .replace(/([\w.+-]+)@([\w-]+(?:\.[\w-]+)+)/g, (_, user: string, domain: string) => `${user.replace(/\./g, ' dot ')} at ${domain.replace(/\./g, ' dot ')}`)
      // Dates in full: "Thu, 29 Oct 2026" → "Thursday, 29 October 2026".
      .replace(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b,?(\s+\d{1,2}\s+)(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\b/g, (_, d: string, mid: string, m: string) => `${DAYS[d]},${mid}${MONTHS[m]}`)
      .replace(/(\b\d{1,2}\s+)(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\b/g, (_, mid: string, m: string) => `${mid}${MONTHS[m]}`)
      // "PIN" is said as a word ("pin"), as people say it, not spelled out letter by letter.
      .replace(/\bPINs?\b/g, (w: string) => w.toLowerCase())
      // Abbreviations letter by letter, so "POS" isn't read as a word.
      .replace(/\b(pos|atm|ussd|bvn|nin|otp)\b/gi, (w: string) => w.toUpperCase().split('').join(' '))
      // Amounts stay amounts: "₦50,000" → "50,000 naira".
      .replace(/₦\s?(\d{1,3}(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?)/g, '$1 naira')
      // References like "FT2345678" or "SBX-40217": letters one by one, then the digits.
      .replace(/\b([A-Z]{1,6})-?(\d{3,})\b/g, (_, letters: string, digits: string) => `${letters.split('').join(' ')}, ${spellDigits(digits)}`)
      // Mixed references like "RF678910NX45": each run of letters, then of digits, one by one.
      .replace(/\b(?=[A-Z\d]*[A-Z])(?=[A-Z\d]*\d)[A-Z\d]{6,}\b/g, (ref) =>
        (ref.match(/[A-Z]+|\d+/g) ?? []).map((part) => (/\d/.test(part) ? spellDigits(part) : part.split('').join(' '))).join(', '),
      )
      // The last four digits of a masked number, one by one: "ends in 4302" → "ends in 4 3 0 2".
      .replace(/\b(end(?:s|ing) in )(\d{4})\b/gi, (_, lead: string, digits: string) => `${lead}${digits.split('').join(' ')}`)
      // Phone and account numbers: any run of 5+ digits (spaces or dashes allowed), not part of an amount.
      .replace(/(?<![\d,.])\d(?:[ -]?\d){4,}(?![\d,])/g, (run) => spellDigits(run))
      .replace(/[•“”]/g, '')
  )
}
