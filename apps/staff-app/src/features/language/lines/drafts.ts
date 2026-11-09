// Lines for the languages still being written: Yorùbá, Igbo and Hausa. None of them is on. They are
// not in LANGUAGES (index.ts), so no conversation can use them: Assisa speaks English or Pidgin until
// native speakers have written and tested every line. `missingLines` says what is still to write.
//
// Switching a language on changes more than its lines (listening, numbers, dates, safety words, the
// voice): the checklist is kept privately in docs/private/Languages_Checklist.md.

import { WORKFLOW } from '../../../data/workflow'
import { EN } from './en'
import { HA } from './ha'
import { IG } from './ig'
import type { Lines } from './index'
import { YO } from './yo'

/** A language being written: its lines so far, and where it stands. */
export type Draft = {
  id: 'yo' | 'ig' | 'ha'
  name: string
  /** Where it stands, in plain words ("needs a native speaker: not live"). */
  status: string
  lines: Partial<Lines>
}

export const DRAFTS: readonly Draft[] = [YO, IG, HA]

/** The complaint form's question wordings, by field: each language words them its own way. */
const QUESTION_PARTS = ['question', 'simpler', 'askFor'] as const

/** Every line English has that `lines` doesn't yet: "askName", "means: Debited twice",
 *  "complaintQuestions: amount.simpler". Empty when the language has them all. */
export function missingLines(lines: Partial<Lines>): string[] {
  const missing: string[] = []
  for (const key of Object.keys(EN) as (keyof Lines)[]) {
    if (key === 'means') {
      for (const type of Object.keys(EN.means)) if (!lines.means?.[type]) missing.push(`means: ${type}`)
    } else if (key === 'complaintQuestions') {
      // English uses the form's own wording (data/workflow.ts), so the form says what is needed.
      for (const f of WORKFLOW.fields) {
        for (const part of QUESTION_PARTS) if (f[part] && !lines.complaintQuestions?.[f.key]?.[part]) missing.push(`complaintQuestions: ${f.key}.${part}`)
      }
    } else if (lines[key] === undefined) missing.push(key)
  }
  return missing
}
