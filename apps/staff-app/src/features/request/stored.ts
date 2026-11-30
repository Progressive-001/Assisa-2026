// The conversation is not saved. (Form-first, stage four.)
//
// What happened before this: the customer's whole conversation was saved with the request, kept for
// 90 days, and read back in the staff console. The guide says it should not be: the form is the
// record, and the conversation was never the point — it was how the form got filled.
//
// Removing it is not just deleting a panel. `chat` is *live state*: the conversation drives the
// turn-taking, the read-back, the resume of a draft. 37 reads across 12 files depend on it. So the
// rule is narrow and exact:
//
//   · the conversation lives in memory while the customer is there, and is never written down;
//   · a request read back from the server starts with an empty one (it is not saved, so it is not
//     there to read);
//   · a record written before this change still has one, and is cleansed as it is read, so old
//     conversations do not linger for their 90 days;
//   · what staff need from the conversation — the customer's own account of what happened — is
//     already on the form as `narrative`, which is what the sheet shows and what a case is built
//     on. Nothing a staff member needs is lost.
//
// What this deliberately does *not* touch: the audit trail. That is a record of what the system
// did, not of what the customer said, and a bank's compliance team is entitled to it.

/** The one field that is never saved. */
export const NOT_SAVED = ['chat'] as const

/**
 * A request as it may be written down: everything but the conversation, and no part of it changed
 * in place. The array is left as `[]` rather than dropped, so the record has one shape whether it
 * was written before this change or after — every reader keeps working, and nothing has to guess.
 */
export function forStorage<T extends Record<string, unknown>>(request: T): T {
  return { ...request, chat: [] }
}

/**
 * A request as it comes back: a record written before this change carries a conversation, and it is
 * dropped on the way in — so an old conversation is gone the moment it is read, not when its
 * retention period happens to run out.
 */
export function fromStorage<T extends Record<string, unknown>>(request: T): T {
  if (!request || typeof request !== 'object') return request
  // Always an array, never a missing key: the conversation is live state that 37 places read, and a
  // record that arrives without one must not make any of them crash. A record written before this
  // change arrives with its conversation and loses it here, on the way in.
  if (Array.isArray(request.chat) && request.chat.length === 0) return request
  return { ...request, chat: [] }
}

/**
 * The change to save for a request, with the conversation left out. `changeToSave` diffs what the
 * screen had against what it has now; when a turn adds a message that diff would include `chat`, and
 * saving it would write the conversation down. Removing the key here means the server is never
 * asked to hold it — and, because a change is the whole of what is compared before and after a
 * save (`savedForm`), never sees a false difference it would try to save again.
 */
export function withoutConversation<T>(record: T): T {
  if (!record || typeof record !== 'object' || !('chat' in record)) return record
  const { chat: _chat, ...rest } = record as Record<string, unknown>
  return rest as T
}
