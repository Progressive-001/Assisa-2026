// The bank's rules for how far Assisa goes by herself. Each bank sets its own: this is how the bank
// keeps control.
//
// Every bank starts on "watch": Assisa reads the bank's systems, tells the customer what she found,
// and prepares what should happen next; a staff member confirms every action (moving money back,
// blocking a card, a dispute with another bank). She changes nothing at the bank by herself.
//
// A bank may later let her "act" within limits it chooses (the two settings below). Nothing in the
// product switches that on today: it is here so the engine, and its tests, already know both.

export type Policy = {
  /** 'watch': a staff member confirms every action. 'act': she may also do the two below alone. */
  mode: 'watch' | 'act'
  /** Acting only: reverse a clear duplicate debit without waiting for a person, up to this many naira (0: never alone). */
  reverseDuplicateAloneUpTo: number
  /** Acting only: block the card at once when the customer doesn't recognise a card debit. */
  blockCardAlone: boolean
  /** The bank's service times, in hours: a refund, an answer from the other bank, the fraud team. */
  hours: { refund: number; dispute: number; fraud: number }
}

export const POLICY: Policy = {
  mode: 'watch',
  reverseDuplicateAloneUpTo: 20_000,
  blockCardAlone: true,
  hours: { refund: 24, dispute: 72, fraud: 120 },
}

/** The same rules for a bank that has let Assisa act within limits. */
export const ACT: Policy = { ...POLICY, mode: 'act' }

/** May she do this alone under these rules? Never on watch. */
export const mayAct = (policy: Policy) => policy.mode === 'act'
