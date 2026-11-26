// The voice evaluation's sentences (docs/VOICE_EVALUATION.md): the same lines, word for word, for
// every variant compared (old instructions or new; marin or cedar), so only the voice differs.
// They follow the owner's six scenarios (brief §8), with fillers, empathy, a read-back and Pidgin.
//
// Built from the language files where the line is hers, so they stay what she really says. Lines with
// `synthetic` hold made-up details, to judge how amounts and dates are read; in Bank Privacy Mode such
// a line is never sent to the outside voice (the tablet's own voice says it), so they are judged here
// only for the times the outside voice may say them (the public demo).

import { EN } from '../language/lines/en.ts'
import { PCM } from '../language/lines/pcm.ts'
import { WORKFLOW } from '../../data/workflow.ts'

/** The complaint form's own question for a detail. */
const ask = (key: string) => WORKFLOW.fields.find((f) => f.key === key)?.question ?? ''

export type EvalSentence = { id: string; scenario: string; language: 'en' | 'pcm'; text: string; synthetic?: boolean }

export const EVAL_SENTENCES: readonly EvalSentence[] = [
  { id: 'en-welcome', scenario: 'Welcome', language: 'en', text: EN.greeting({ partOfDay: 'morning', guest: false }) },
  { id: 'en-a', scenario: 'A. A complaint explained', language: 'en', text: `${EN.natural.understood[0]} ${ask('amount')}` },
  { id: 'en-b', scenario: 'B. Several details at once', language: 'en', text: `${EN.natural.understood[1]} ${ask('txnRef')}` },
  { id: 'en-c', scenario: 'C. A correction', language: 'en', text: EN.correctedTheTo({ opener: EN.natural.corrected[1], label: 'transaction date', value: 'Monday, 23 November 2026' }), synthetic: true },
  { id: 'en-d', scenario: 'D. No reference', language: 'en', text: `${EN.natural.declined[0]} ${ask('resolution')}` },
  { id: 'en-e', scenario: 'E. A distressed customer', language: 'en', text: EN.natural.empathy[0] },
  { id: 'en-f', scenario: 'F. The question she is cut in on', language: 'en', text: ask('txnRef') },
  { id: 'en-filler-noted', scenario: 'Filler: noting a choice', language: 'en', text: EN.notedFieldOnScreen({ opener: EN.natural.fillers.noted[0], label: 'email address' }) },
  { id: 'en-filler-clarify', scenario: 'Filler: asking again', language: 'en', text: `${EN.natural.fillers.clarify[0]} ${EN.natural.clarify[0]} ${ask('amount')}` },
  { id: 'en-filler-transition', scenario: 'Filler: moving on', language: 'en', text: `${EN.natural.fillers.transition[1]} ${EN.natural.transition[0]}` },
  { id: 'en-readback', scenario: 'Read-back (precise)', language: 'en', text: 'Transfer not received: 200,000 naira, on Wednesday, 25 November 2026, on the mobile app. Is everything correct?', synthetic: true },
  { id: 'en-safety', scenario: 'Safety notice', language: 'en', text: EN.safety },
  { id: 'pcm-welcome', scenario: 'Welcome (Pidgin)', language: 'pcm', text: PCM.greeting({ partOfDay: 'morning', guest: false }) },
  { id: 'pcm-understood', scenario: 'A. Understood (Pidgin)', language: 'pcm', text: PCM.natural.understood[1] },
  { id: 'pcm-d', scenario: 'D. No reference (Pidgin)', language: 'pcm', text: PCM.natural.declined[0] },
  { id: 'pcm-e', scenario: 'E. Distressed (Pidgin)', language: 'pcm', text: PCM.natural.empathy[0] },
  { id: 'pcm-filler', scenario: 'Filler (Pidgin)', language: 'pcm', text: PCM.notedFieldOnScreen({ opener: PCM.natural.fillers.noted[1], label: 'email address' }) },
]

/** What each variant is scored on: the brief's §9, each 1 (poor) to 5 (excellent), but latency (measured)
 *  and privacy (checked by the script). */
export const CRITERIA = [
  'Human-like naturalness',
  'Filler-word appropriateness',
  'Emotional expression',
  'Nigerian English pronunciation',
  'Clarity',
  'Speaking pace',
  'Consistency with the other lines',
] as const
