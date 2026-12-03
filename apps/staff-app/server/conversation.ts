// The conversation is never kept (an owner decision, and a promise on the website). A request saved on
// the server holds the form's answers and what was done to them, never what was said:
//
//   · `chat` is saved as an empty list and `narrative` as an empty text, so the request keeps its shape
//     (old and new screens both work);
//   · an answer's `heard` (the words it was taken from) is dropped;
//   · the in-request audit trail keeps who, what and when, never the line's `detail`, which is where a
//     screen put values and free text ("Name on the form: ...", what the customer asked for). The
//     server's own lines (a decision, the ID check) keep theirs: they hold amounts and references from
//     the bank, never the customer's words.
//
// The browser may keep the conversation in memory for the live session. Requests saved before this
// rule are cleaned whenever they are read (requestStore.ts), without changing when they expire.

/** The action of a line only the server writes: its detail is kept. */
export const ID_CHECK_ACTION = 'Recorded the ID check'
/** Lines only the server writes (cases.ts, and the ID check in requests.ts): never taken from a screen. */
export const SERVER_ACTIONS = new Set(['Approved the refund', 'Chose to handle it', ID_CHECK_ACTION])

/** The parts of a request that hold the conversation itself. */
export const CONVERSATION_PARTS = new Set(['chat', 'narrative'])

const plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The audit line without its detail, unless the server wrote it. */
function withoutDetail(line: unknown): unknown {
  if (!plain(line) || !('detail' in line) || (typeof line.action === 'string' && SERVER_ACTIONS.has(line.action))) return line
  const { detail: _detail, ...rest } = line
  return rest
}

/** The request as the server keeps it: without the conversation. The same object when there is
 *  nothing to take out (so a caller can tell), a copy otherwise. */
export function withoutConversation<R extends Record<string, unknown>>(request: R): R {
  let next: Record<string, unknown> = request
  const set = (key: string, value: unknown) => {
    if (next === request) next = { ...request }
    next[key] = value
  }
  if ('chat' in request && !(Array.isArray(request.chat) && request.chat.length === 0)) set('chat', [])
  if ('narrative' in request && request.narrative !== '') set('narrative', '')
  if (plain(request.values) && Object.values(request.values).some((v) => plain(v) && 'heard' in v)) {
    set(
      'values',
      Object.fromEntries(
        Object.entries(request.values).map(([key, v]) => {
          if (!plain(v) || !('heard' in v)) return [key, v]
          const { heard: _heard, ...rest } = v
          return [key, rest]
        }),
      ),
    )
  }
  if (Array.isArray(request.audit) && request.audit.some((line) => withoutDetail(line) !== line)) set('audit', request.audit.map(withoutDetail))
  return next as R
}
