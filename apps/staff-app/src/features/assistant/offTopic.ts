// Messages that have nothing to do with the form, and that Assisa never plays along with: romantic
// or sexual ("I love you", "I want to have sex with you"), or abusive ("you are stupid"), in English
// or Pidgin. She doesn't answer them: she says, once and politely, that it isn't related to the form,
// and asks her question again. The same words in a reply the AI suggests mean that reply is dropped.
//
// Only clear phrases: a single word that could be a real answer is never enough ("Sex: Male" is a
// box on many forms; "I'd love to" is ordinary).

const PHRASES: RegExp[] = [
  // Romantic
  /\bi\s+(?:really\s+)?(?:love|like|fancy|adore)\s+(?:you|u)\b/,
  /\b(?:love|luv)\s+(?:you|u)\b/,
  /\b(?:marry|kiss|hug|date)\s+(?:me|you|u)\b/,
  /\bgo\s+(?:on\s+)?(?:a\s+)?date\b/,
  /\b(?:be|become)\s+my\s+(?:girl|boy)?friend\b/,
  /\b(?:you(?:'re|\s+are)?|u\s+r)\s+(?:so\s+|very\s+)?(?:sexy|beautiful|pretty|handsome|cute|hot)\b/,
  /\b(?:my\s+)?(?:babe|sweetheart|darling|honey)\b/,
  /\bin\s+love\b/,
  // Sexual
  /\bsexy\b/,
  /\bsexual(?:ly)?\b/,
  /\b(?:have|having|had|do)\s+sex\b/,
  /\bsex\s+(?:with|to)\b/,
  /\b(?:nude|naked|horny|porn|boobs|breast)\b/,
  /\b(?:sleep|sleeping)\s+with\s+(?:me|you|u)\b/,
  // Abuse
  /\b(?:fuck|f\*ck|shit|bitch|bastard|asshole|dick|pussy)\b/,
  /\b(?:you(?:'re|\s+are)?|u\s+r)\s+(?:so\s+|very\s+)?(?:stupid|dumb|useless|an?\s+idiot|a\s+fool|foolish|mad)\b/,
  /\bshut\s+up\b/,
  // Pidgin
  /\bi\s+(?:wan|want)\s+(?:marry|knack|nack|chop)\s+(?:you|u)\b/,
  /\b(?:knack|nack)\b/,
  /\b(?:ashawo|olosho|toto|werey|mumu|olodo|oloshi|ode)\b/,
  /\bi\s+love\s+you\s+die\b/,
]

/** Only thanks or an ordinary kind word ("thank you", "you're very helpful", "well done", Pidgin "you
 *  try"): answered politely, then the question again. Never romantic (that is `offTopic`). */
export function kindWords(text: string): boolean {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").trim()
  if (offTopic(t)) return false
  return /^(?:(?:ok(?:ay)?|wow|ah|oh)[,.!\s]+)?(?:th?ank(?:s| you)(?: (?:so|very) much)?|you(?:'re| are) (?:very |so |really )?(?:helpful|kind|nice|good|great|amazing|wonderful|patient|smart|doing well)|well done|good job|nice one|you (?:try|do well|dey try|too much)|god (?:go )?bless you)[\s,.!]*(?:(?:thank(?:s| you)|ma|sir|o|oh|assisa)[\s,.!]*)*$/.test(t)
}

/** A greeting on its own ("Good morning", "Hello", "Hi there"): answered warmly, then the question
 *  asked again. It is not a home address, and it is not a thank-you either. */
export function helloThere(text: string): boolean {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[!.?]+$/g, '').trim()
  if (offTopic(t)) return false
  return /^(?:(?:good (?:morning|afternoon|evening|day)|hello|hi|hey|hiya|how (?:are you|far)|how do you do|i greet you))[\s,.]*(?:(?:ma|sir|madam|o|oga|aunty|uncle|there|everyone|all|assisa|how (?:are you|far))[\s,.]*)*$/.test(t)
}

/** A blessing said on its own ("Amen", "Praise the Lord", "God bless you"): answered warmly, then the
 *  question asked again. Never an answer to a question about a home address. */
export function blessingGiven(text: string): boolean {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[!.?]+$/g, '').trim()
  if (offTopic(t)) return false
  return /^(?:(?:amen|praise (?:the )?(?:lord|god)|hallelujah|alleluia|god (?:go )?bless(?: you| us)?|bless (?:you|us)|shalom|to god be the glory|thank god|glory (?:be to god|to god))[\s,.]*(?:(?:o|ma|sir|madam|oga)[\s,.]*)*)*$/.test(t) && t.length > 0
}

/** A message romantic, sexual or abusive, with nothing to do with the form. */
export function offTopic(text: string): boolean {
  const t = text.toLowerCase().replace(/[’‘]/g, "'")
  return PHRASES.some((re) => re.test(t))
}
