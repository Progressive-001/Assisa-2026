import { Language } from '../types/form';

/**
 * The words of the two screens before the form: the welcome, and what the visitor came for.
 * In English and Nigerian Pidgin, the two languages the form itself is filled in.
 *
 * Kept in one place so the three screens (welcome, form, situation) read as one voice, and so the
 * demo's promise is stated on every one of them: made-up details only, nothing kept.
 */
export type IntroLines = {
  good: (part: 'morning' | 'afternoon' | 'evening') => string
  iAm: string
  promiseTalk: string
  promiseCleared: string
  start: string
  demoNotice: string
  formTitle: string
  formSub: string
  upload: string
  uploadSub: string
  scenarioTitle: string
  scenarioSub: string
  scenarioBack: string
  yourTurn: string
}

const en: IntroLines = {
  good: (part) => `Good ${part}.`,
  iAm: 'I’m Assisa. I’ll fill your form with you.',
  promiseTalk: 'Talk or type',
  promiseCleared: 'Cleared when you finish',
  start: 'Start',
  demoNotice: 'This is a demo, so the details are made up, and nothing you type is kept.',
  formTitle: 'What did you come for?',
  formSub: 'Choose one. You can ask for anything else at the desk.',
  upload: 'Upload your own form',
  uploadSub: 'A PDF of the form you were given. I’ll read it and fill it in with you.',
  scenarioTitle: 'Which made-up customer would you like to play?',
  scenarioSub: 'Their details go on the form, so yours stay yours.',
  scenarioBack: 'Choose a different form',
  yourTurn: 'Your turn: just talk, or tap the answer',
}

const pcm: IntroLines = {
  good: (part) => `Good ${part}.`,
  iAm: 'Na me be Assisa. I go fill your form with you.',
  promiseTalk: 'Talk or type',
  promiseCleared: 'E go clear when you finish',
  start: 'Start',
  demoNotice: 'Na demo be this, so the details na make-up, and nothing wey you type no dey keep.',
  formTitle: 'Wetin you come do?',
  formSub: 'Pick one. You can ask for anything else for the desk.',
  upload: 'Upload your own form',
  uploadSub: 'PDF of the form wey dem give you. I go read am, then fill am with you.',
  scenarioTitle: 'Which customer wey we make up you wan play?',
  scenarioSub: 'Na their details go enter the form, so your own go stay yours.',
  scenarioBack: 'Pick another form',
  yourTurn: 'Your turn: just talk, or tap the answer',
}

export function introLines(language: Language): IntroLines {
  return language === 'pcm' ? pcm : en
}

/** Morning before 12, afternoon before 17, evening after (the same split the branch kiosk uses). */
export function partOfDay(now: Date = new Date()): 'morning' | 'afternoon' | 'evening' {
  const h = now.getHours()
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'
}
