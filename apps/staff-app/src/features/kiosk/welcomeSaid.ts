import { linesFor, type Language } from '../language/lines'

// What Assisa says on the demo's welcome. It never changes (only "morning", "afternoon" or "evening"),
// so it ships as a recording (public/voice) and is never asked of the voice service: the screen says
// these lines, and `npm run voice:record` records exactly these.

export type PartOfDay = 'morning' | 'afternoon' | 'evening'
export const PARTS_OF_DAY: readonly PartOfDay[] = ['morning', 'afternoon', 'evening']

/** The languages she says her welcome in, in order. */
export const WELCOME_LANGUAGES: readonly Language[] = ['en', 'pcm']

/** Her welcome in one language: her hello, what she is for, and that this is a demo. */
export function welcomeSaid(lang: Language, partOfDay: PartOfDay): string[] {
  const T = linesFor(lang)
  return [`${T.kioskGood({ partOfDay })} ${T.kioskIAm}`, T.kioskWelcome, T.demoWelcomeSaid]
}

/** Every line of the welcome, at any time of day, in each language: the lines to record. */
export function everyWelcomeLine(): { text: string; language: Language }[] {
  const lines: { text: string; language: Language }[] = []
  for (const language of WELCOME_LANGUAGES) {
    const seen = new Set<string>()
    for (const part of PARTS_OF_DAY) {
      for (const text of welcomeSaid(language, part)) {
        if (seen.has(text)) continue
        seen.add(text)
        lines.push({ text, language })
      }
    }
  }
  return lines
}
