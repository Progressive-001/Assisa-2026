// Every line Assisa says, in Yorùbá: a DRAFT, not live. No line is written yet, on purpose: a wrong
// line in a bank is worse than none, so native speakers write them (never a machine translation).
//
// To fill it in:
// - Copy a key from en.ts and write its line in Yorùbá: the same meaning, plain and respectful, and
//   the same safety rules (never ask for a PIN, password, OTP, BVN or NIN; promise nothing).
// - A line with values is a small function, `(v) => …`: keep every `${v.…}` the English one uses
//   (names, amounts, dates, labels), and keep the name `v`. The tests check that none is dropped.
// - A second native speaker reads every line before it counts.
// `npx vitest run tests/language` lists what is still missing. The checklist for switching a
// language on is kept privately in docs/private/Languages_Checklist.md.

import type { Draft } from './drafts'

export const YO: Draft = {
  id: 'yo',
  name: 'Yorùbá',
  status: 'needs a native speaker: not live',
  lines: {},
}
