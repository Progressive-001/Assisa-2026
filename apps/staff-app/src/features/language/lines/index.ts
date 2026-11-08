// One place for every line Assisa says to the customer. Each language provides all of them, with
// the same shape (`Lines`), so nothing she says is left in English by mistake. English for now;
// Nigerian Pidgin comes next.

import { EN } from './en'

/** Every line Assisa says: a language must provide each one, in the same shape. */
export type Lines = typeof EN

/** The languages Assisa speaks. */
export type Language = 'en'

const LINES: Record<Language, Lines> = { en: EN }

/** The lines for a language (English by default). */
export function linesFor(language: Language = 'en'): Lines {
  return LINES[language]
}
