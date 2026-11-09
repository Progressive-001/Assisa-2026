// The buttons under Assisa's question, said aloud after it, so a customer who can't read them hears
// the choices too: "Okay, which of these best describes what happened? Is it unrecognised debit,
// debited twice, transfer not received, ATM debited, no cash, or something else?"

import type { AssistedRequest } from '../../types'
import { isGuest } from '../guest/guest'
import { linesFor } from '../language/lines'
import { awaitingCustomer, quickReplies } from './agent'

/** What to say after Assisa's message `id`: the choices to tap, in the conversation's language. Only
 *  after her last message, only for a question with options (or "which detail to correct"), and
 *  nothing when the message already names them or the buttons are only yes or no. */
export function choicesSaid(r: AssistedRequest, id: number): string {
  const last = r.chat.filter((m) => m.from === 'assistant').at(-1)
  if (!last || last.id !== id || !awaitingCustomer(r.phase)) return ''
  const L = linesFor(r.language)
  // The same buttons the customer sees (a guest has no staff member or paper form).
  const replies = quickReplies(r).filter((x) => !isGuest() || !/staff|paper/i.test(x))
  const options = r.phase === 'ask' && r.asking?.mode === 'ask' && replies.length >= 2 ? replies : r.phase === 'correct' ? replies.slice(1) : []
  if (options.length < 2) return ''
  // Already said in the question ("Was it a transfer, a card payment… or something else?"). Two
  // answers that don't fit are always offered aloud as the two to choose between.
  const said = last.text.toLowerCase()
  if (!r.asking?.clash && options.filter((o) => said.includes(o.toLowerCase())).length >= options.length - 1) return ''
  const list = L.orList({ items: options })
  return r.phase === 'correct' ? L.hintOptions({ options: list }) : L.choicesAre({ options: list })
}
