// A made-up answer the visitor tapped in the demo, sent for them as if they had typed it.

/** A line to send for the customer. A new `id` is a new tap. `at`: the last message in the
 *  conversation when it was tapped, which is the question it answers. */
export type Outbox = { text: string; id: number; at?: number }

/**
 * Is this tapped answer to be sent now? Once, on the customer's turn (a tap while Assisa is still
 * talking waits for her to finish), and only while the question it was tapped for is still the open
 * one. A tap from earlier is never sent again: when the conversation came back on the screen (after
 * "Are you still there?"), the answer tapped for an earlier question used to go out a second time,
 * as the answer to whatever she was asking by then.
 */
export function outboxDue(outbox: Outbox | undefined, sentId: number, lastMessage: number, waiting: boolean): boolean {
  if (!outbox || outbox.id === sentId || !waiting) return false
  return outbox.at === undefined || outbox.at === lastMessage
}
