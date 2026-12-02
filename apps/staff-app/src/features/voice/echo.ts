// Assisa's own voice, heard back. While she talks, listening stays on so the customer can cut in;
// her voice from the speaker can come back through the microphone. When the words heard are mostly
// the words of her own last line, it was her, not the customer: carry on and listen again, instead
// of answering it ("Sorry, I didn't catch that") before the customer has said anything.

const wordsOf = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .match(/[a-z0-9]+/g) ?? []

/** Mostly the words of her line (at least two words, seven in ten of them hers). */
/** Four or more words, every one of them from Assisa's line: her own words played back, even when
 *  listening wasn't in doubt (a customer's own answer is never all her words). */
export function wordForWord(said: string, line: string | undefined): boolean {
  if (!line) return false
  const heard = wordsOf(said)
  if (heard.length < 4) return false
  const hers = new Set(wordsOf(line))
  return heard.every((w) => hers.has(w))
}

export function isEcho(said: string, line: string | undefined): boolean {
  if (!line) return false
  const heard = wordsOf(said)
  if (heard.length < 2) return false
  const hers = new Set(wordsOf(line))
  return heard.filter((w) => hers.has(w)).length / heard.length >= 0.7
}

/** Two or more words that run, in order, inside Assisa's line: a piece of her own sentence caught
 *  by the microphone, however short ("date of birth"). One word is never enough: a customer's "yes"
 *  is also in her line. */
export function insideLine(said: string, line: string | undefined): boolean {
  if (!line) return false
  const heard = wordsOf(said)
  if (heard.length < 2) return false
  return ` ${wordsOf(line).join(' ')} `.includes(` ${heard.join(' ')} `)
}
