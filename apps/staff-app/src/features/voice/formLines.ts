// The form screen's fixed lines that Assisa says aloud. They hold nothing of the customer's, so her voice may say
// them anywhere: in Bank Privacy Mode too, where the server allows approved lines only (privacy/approvedLines.ts).
// Read by the form screen (apps/form-first) and by the server, so this file imports nothing.

type Line = { en: string; pcm: string }

export const FORM_LINES = {
  /** Nobody spoke for a while: listening has paused. */
  silence: { en: 'Tap the mic or type your answer', pcm: 'Tap the mic or type your answer make we continue' },
  /** Listening was open for as long as it may be. */
  cap: { en: 'I have listened a lot. Tap the mic to talk, or type your answer.', pcm: 'I don listen plenty. Tap the mic to talk, or type your answer.' },
  /** The microphone was refused. */
  denied: { en: 'The microphone is off, so please type your answer.', pcm: 'Microphone no dey work. Abeg type your answer.' },
  /** Listening cannot be had on this tablet. */
  noListening: { en: "Listening isn't available on this tablet; please type.", pcm: 'Listening no dey work for this tablet. Abeg type your answer.' },
  /** In place of the form's own introduction, which names the form and counts its questions. */
  intro: { en: 'I’ll help you fill this form. I’ll ask one question at a time. Let’s start.', pcm: 'I go help you fill this form. I go dey ask one question at a time. Make we start.' },
  /** After a guess shown on the screen. */
  isThatRight: { en: 'Please look at the screen. Is that right?', pcm: 'Abeg look the screen. Na so?' },
  /** The read-back, where her voice may not say the customer's answers. */
  checkScreen: { en: 'Please check your details on the screen.', pcm: 'Abeg check your details for the screen.' },
} as const satisfies Record<string, Line>

export const formLine = (line: keyof typeof FORM_LINES, language: 'en' | 'pcm'): string => FORM_LINES[line][language]
