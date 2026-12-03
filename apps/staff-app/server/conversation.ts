// The conversation is never kept (an owner decision, and a promise on the website). A request saved on
// the server holds the form's answers and what was done to them, never what was said:
//
//   · `chat` is saved as an empty list and `narrative` as an empty text, so the request keeps its shape
//     (old and new screens both work);
//   · an answer's `heard` (the words it was taken from) is dropped;
//   · the in-request audit trail keeps who, what and when, never the line's `detail`, which is where a
//     screen put values and free text ("Name on the form: ...", what the customer asked for). The
//     server's own lines (a decision, the ID check) keep theirs: they hold amounts and references from
//     the bank, never the customer's words;
//   · a screen's audit line says what it did only in one of the KNOWN action names below, never free text
//     (a line that names a form's own detail, "Changed Amount", keeps the name only if it is one of that form's
//     labels, else only the verb: "Changed a detail"). An action that is none of these is saved as "Updated the request";
//   · a staff check (`staffChecks`) keeps what was checked and the result, never what the customer said
//     (`said`): the name the customer gave is on the form, and the bank's own record is `identity`;
//   · EXCEPTION, kept on purpose (the owner's decision): `identity.disputedName` is KEPT. It is the name the customer
//     gave when it did not match the bank's account, which staff need for the identity check, and it is the answer
//     to the form's name question, not conversation. It is the one place a name the customer gave is saved outside
//     `values`; nothing else they said is. A test pins it (tests/server/hardening.test.ts).
//
// The browser may keep the conversation in memory for the live session. Requests saved before this
// rule are cleaned whenever they are read (requestStore.ts), without changing when they expire.

/** The action of a line only the server writes: its detail is kept. */
export const ID_CHECK_ACTION = 'Recorded the ID check'
/** Lines only the server writes (cases.ts, and the ID check in requests.ts): never taken from a screen. */
export const SERVER_ACTIONS = new Set(['Approved the refund', 'Chose to handle it', ID_CHECK_ACTION])

/** What a screen's audit line may say it did. Fixed words the console writes (the dynamic ones, which name a
 *  form's detail, are cut down to a verb below). */
export const KNOWN_ACTIONS = new Set([
  'Request started', 'Started at the kiosk', 'Took this one', 'Changed the language', 'Sent to the staff member on duty', 'Chose who is attending',
  'Confirmed the read-back', 'Customer confirmation cleared', 'Heard the notice and chose', 'Name confirmed', 'Name reviewed with the customer',
  'Removed sensitive values before processing', 'Asked the customer to repeat', 'Customer asked for another service', 'Staff to review', 'Sent to the bank’s usual process',
  'Checked the ID at the desk', 'Details from the bank’s records', 'Identity: Verified', 'Identity: Not verified', 'Identity: Check unavailable', 'Identity: Not checked', 'Identity: Needs staff review',
  'Started looking into the complaint', 'Stopped looking into the complaint', 'Found the account', 'Account not found', 'Found the transaction', 'Transaction not found on the statement',
  'Raised a dispute with the other bank', 'Couldn’t raise a dispute', 'Payment network answered', 'No clear answer from the payment network', 'Read the ATM journal', 'ATM journal: cash given out',
  'Found the duplicate debit', 'No clear duplicate', 'Blocked the card', 'Couldn’t block the card', 'The refund didn’t go through', 'Paid the refund back', 'Reversed the duplicate',
  'Opened a complaint ticket', 'Couldn’t open a complaint ticket', 'Prepared a refund for approval', 'Handed to a staff member', 'Acknowledged', 'Declined', 'No acknowledgement yet', 'Not sent',
  'Recorded bank reference', 'Printed the form', 'Reprinted the form',
  // What a line that names a form's own detail is cut down to.
  'Set a detail', 'Changed a detail', 'Corrected a detail', 'Checked a detail with the customer', 'Left a detail for staff',
])
/** Said for an action that is none of the known ones. */
export const OTHER_ACTION = 'Updated the request'

/** The console's lines that name one of the form's own details: "Set Amount", "Changed Phone number", "Corrected …",
 *  "Checked … with the customer", "Left … for staff", and what each is cut down to when the name is not one of the form's labels. */
const NAMING: { match: RegExp; generic: string }[] = [
  { match: /^Set (.+)$/, generic: 'Set a detail' },
  { match: /^Changed (.+)$/, generic: 'Changed a detail' },
  { match: /^Corrected (.+)$/, generic: 'Corrected a detail' },
  { match: /^Checked (.+) with the customer$/, generic: 'Checked a detail with the customer' },
  { match: /^Left (.+) for staff$/, generic: 'Left a detail for staff' },
]

/** An audit action as the server keeps it: a known name as it is. A line that names a detail keeps the name only when
 *  it is one of `labels` (the labels of the request's own form); otherwise it is cut down to the verb ("Changed a
 *  detail"). Anything else a screen sent is "Updated the request": an action is never free text. */
export function knownAction(action: string, labels?: ReadonlySet<string>): string {
  if (KNOWN_ACTIONS.has(action) || SERVER_ACTIONS.has(action)) return action
  for (const { match, generic } of NAMING) {
    const label = match.exec(action)?.[1]
    if (label !== undefined) return labels?.has(label) ? action : generic
  }
  return OTHER_ACTION
}

/** The parts of a request that hold the conversation itself. */
export const CONVERSATION_PARTS = new Set(['chat', 'narrative'])

const plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The audit line without its detail, unless the server wrote it. */
function withoutDetail(line: unknown): unknown {
  if (!plain(line) || !('detail' in line) || (typeof line.action === 'string' && SERVER_ACTIONS.has(line.action))) return line
  const { detail: _detail, ...rest } = line
  return rest
}

/** The staff checks without what the customer said: what was checked, and when. */
function withoutSaid(checks: unknown[]): unknown[] {
  return checks.map((c) => {
    if (!plain(c) || !('said' in c)) return c
    const { said: _said, ...rest } = c
    return rest
  })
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
  if (Array.isArray(request.staffChecks) && request.staffChecks.some((c) => plain(c) && 'said' in c)) set('staffChecks', withoutSaid(request.staffChecks))
  if (Array.isArray(request.audit) && request.audit.some((line) => withoutDetail(line) !== line)) set('audit', request.audit.map(withoutDetail))
  return next as R
}
