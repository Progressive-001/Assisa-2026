// The customer cut in while Assisa was talking (their own words came through, or they tapped to
// speak). She stops, like a person would. What she then leaves unsaid is only her question, the last
// line of her turn, because they have just answered it or are about to. Everything else she had to
// tell them is still said: a customer who can't read the screen hears every line.
//
// (It used to be everything: every line not yet said was shown as text only, the safety notice with it.)

export type CutIn = {
  /** Her question, not yet said: shown without being spoken (it has been answered). */
  answered?: number
  /** The line she was saying when they cut in: said again, whole, once they have spoken (it was
   *  talked over). Not her question: that one is answered. */
  again?: number
}

/**
 * What a cut-in does to her turn.
 * `hers`: the ids of her lines, in order. `shownUpTo`: her lines up to this id are on the screen
 * already (said, or being said). `saying`: the line she is saying now (0: none).
 */
export function cutInOn(hers: readonly number[], shownUpTo: number, saying: number): CutIn {
  const question = hers.at(-1)
  if (question === undefined) return {}
  return {
    ...(question > shownUpTo ? { answered: question } : {}),
    ...(saying && saying !== question ? { again: saying } : {}),
  }
}
