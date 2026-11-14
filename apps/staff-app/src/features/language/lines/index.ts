// One place for every line Assisa says to the customer. Each language provides all of them, with
// the same shape (`Lines`), so nothing she says is left in English by mistake: English (en.ts) and
// Nigerian Pidgin (pcm.ts).
//
// The conversation's own language decides: whatever answers a conversation runs inside
// `speaking(request.language, …)`, and `lines` gives that language's lines meanwhile.

import { EN } from './en'
import { PCM } from './pcm'

/** Every line Assisa says: a language must provide each one, in the same shape. */
export type Lines = typeof EN

/** The languages Assisa speaks: English, and Nigerian Pidgin. */
export type Language = 'en' | 'pcm'
export const LANGUAGES: readonly Language[] = ['en', 'pcm']

const LINES: Record<Language, Lines> = { en: EN, pcm: PCM }

/** The lines for a language (English by default). */
export function linesFor(language: Language = 'en'): Lines {
  return LINES[language] ?? EN
}

let current: Language = 'en'

/** Run `answer` in a conversation's language: every line it says comes from that language. */
export function speaking<T>(language: Language | undefined, answer: () => T): T {
  const was = current
  current = language && LINES[language] ? language : 'en'
  try {
    return answer()
  } finally {
    current = was
  }
}

/** The language of the conversation being answered now (see `speaking`), English otherwise. */
export const currentLanguage = (): Language => current

/** The lines of the conversation being answered now (see `speaking`), English otherwise. */
export const lines: Lines = new Proxy({} as Lines, { get: (_lines, key) => LINES[current][key as keyof Lines] })
