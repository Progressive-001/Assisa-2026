// Comparing OpenAI voices for Assisa: the same lines in every voice, and a scorecard.
//
// The lines go through exactly what a real message goes through (speakable, tone, name
// pronunciation, Assisa's voice profile), so a voice is judged as it would sound with a customer.
// All details are made up. Each line is made once and kept on this laptop, so replaying is free.

export type AuditionLine = { id: string; label: string; text: string; names?: string[] }

export const AUDITION_LINES: AuditionLine[] = [
  { id: 'greeting', label: 'Greeting', text: 'Good morning. I’m Assisa, the bank’s digital assistant. I’m here to make this easier.' },
  { id: 'empathy', label: 'Empathy', text: 'I’m sorry to hear that, Oyerinde. Let’s sort it out.', names: ['Oyerinde'] },
  { id: 'clarify', label: 'Clarification', text: 'Just to make sure I understand, did the money leave your account but not reach the person?' },
  { id: 'amount', label: 'Amount', text: 'Thank you. I’ve noted ₦2,000,000.' },
  { id: 'correction', label: 'Correction', text: 'Of course. I’ve corrected your phone number. It now ends in 5004.' },
  { id: 'reassure', label: 'Reassurance', text: 'That’s alright. We can continue without it.' },
  {
    id: 'details',
    label: 'Names, dates and numbers',
    text: 'Oyerinde Emmanuel Oluwatosin, you sent ₦200,000 on Wed, 15 Oct 2025. Your account number ends in 4884, and the reference is RF678910NX45.',
    names: ['Oyerinde Emmanuel Oluwatosin'],
  },
  { id: 'confirm', label: 'Final confirmation', text: 'Thank you for confirming. Your complaint is ready for the bank staff.' },
]

/** The voices worth comparing first (OpenAI recommends marin and cedar; gleam sounded good in a first listen). */
export const CANDIDATES = ['marin', 'cedar', 'gleam', 'coral', 'sage', 'verse']

export const MEASURES = [
  'Naturalness',
  'Warmth',
  'Nigerian English clarity',
  'Pronunciation',
  'Conversational pacing',
  'Empathy',
  'Number pronunciation',
  'Consistency',
  'Interruption handling',
  'Overall suitability',
] as const

/** voice → measure → 1..5 */
export type Scores = Record<string, Partial<Record<(typeof MEASURES)[number], number>>>

const KEY = 'assisa.voiceAudition.v1'

/** Scores are a note for whoever is comparing on this laptop; storage may be blocked. */
export function loadScores(): Scores {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Scores
  } catch {
    return {}
  }
}

export function saveScores(scores: Scores) {
  try {
    localStorage.setItem(KEY, JSON.stringify(scores))
  } catch {
    // Blocked: the scores last for this visit only.
  }
}

/** The average of the measures scored so far (null when none). */
export function average(s: Scores[string] | undefined): number | null {
  const values = Object.values(s ?? {}).filter((v): v is number => typeof v === 'number')
  return values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null
}

/** The scorecard as a table to paste into a message or document. */
export function resultsTable(scores: Scores, voices = CANDIDATES): string {
  const name = (v: string) => v[0].toUpperCase() + v.slice(1)
  const rows = [
    `| Measurement | ${voices.map(name).join(' | ')} |`,
    `|---|${voices.map(() => '---:').join('|')}|`,
    ...MEASURES.map((m) => `| ${m} | ${voices.map((v) => scores[v]?.[m] ?? '–').join(' | ')} |`),
    `| **Average** | ${voices.map((v) => average(scores[v]) ?? '–').join(' | ')} |`,
  ]
  return rows.join('\n')
}
