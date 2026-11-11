// The bank's rules for what Assisa may do alone. Each bank sets its own: this is how the bank keeps
// control. Moving money back needs a staff member's approval, except a duplicate debit Assisa can
// see clearly, up to a limit the bank chooses.

export type Policy = {
  /** Reverse a clear duplicate debit without waiting for a person, up to this many naira (0: never alone). */
  reverseDuplicateAloneUpTo: number
  /** Block the card at once when the customer doesn't recognise a card debit: it protects them. */
  blockCardAlone: boolean
  /** The bank's service times, in hours: a refund, an answer from the other bank, the fraud team. */
  hours: { refund: number; dispute: number; fraud: number }
}

export const POLICY: Policy = {
  reverseDuplicateAloneUpTo: 20_000,
  blockCardAlone: true,
  hours: { refund: 24, dispute: 72, fraud: 120 },
}
