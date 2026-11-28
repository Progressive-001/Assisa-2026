// What Assisa needs from a bank's systems to look into a complaint, the way a customer care
// representative does at the desk. Each bank connects its own systems behind this (its core banking,
// the NIBSS payment network, its card system, its complaints system); the demo uses a pretend bank
// with made-up accounts (pretendBank.ts). Nothing here is a real bank.

import type { NetworkStatus } from '../../types.ts'

/** A customer's account, as the bank's core system shows it. */
export type Account = {
  /** The last 4 digits only: Assisa never keeps or shows the full number. */
  last4: string
  /** The name on the bank's record. */
  name: string
  /** The customer's debit card, if they have one: its last 4 digits, and whether it's blocked. */
  card?: { last4: string; blocked: boolean }
}

/** One line of the account's statement. */
export type Txn = {
  id: string
  /** In naira; a debit is positive here, `direction` says which way. */
  amount: number
  direction: 'debit' | 'credit'
  at: number
  /** 'Mobile app', 'ATM', 'POS terminal', … (the complaint form's channel options). */
  channel: string
  /** 'Transfer', 'Card payment', 'ATM withdrawal', … (the complaint form's type options). */
  type: string
  /** The person or shop, as the statement names them ("ADEBAYO K.", "GOODLIFE MART LEKKI"). */
  to?: string
  toBank?: string
  /** A transfer's NIBSS session ID. */
  sessionId?: string
  atm?: string
  /** A refund or reversal of another line (its id). */
  reverses?: string
}

export interface BankSystem {
  /** Find the account; null when the bank has no such account. */
  account(accountNumber: string): Promise<Account | null>
  /** The statement lines from `from` to `to` (ms since epoch), newest first. */
  statement(accountNumber: string, from: number, to: number): Promise<Txn[]>
  /** Ask the payment network what happened to a transfer. `code` is its response code ("00", "91"). */
  network(sessionId: string): Promise<{ status: NetworkStatus; code: string }>
  /** The ATM's own journal: did it give out the cash for this withdrawal? */
  atmJournal(txnId: string): Promise<{ dispensed: boolean; atm: string }>
  /** The card network's settlement: which of these card payments the shop actually collected. A
   *  double debit where the shop collected only one is a clear duplicate. Optional: without it, two
   *  identical payments minutes apart are taken as a clear duplicate. */
  settled?(txnIds: string[]): Promise<string[]>
  /** Block the account's debit card at once. */
  blockCard(accountNumber: string): Promise<{ last4: string }>
  /** Pay money back for a statement line. The same `key` never pays twice. */
  refund(accountNumber: string, txnId: string, amount: number, key: string): Promise<{ ref: string }>
  /** Log the complaint in the bank's complaints system; the ticket is the customer's reference. */
  openTicket(requestId: string, summary: string): Promise<{ ticket: string }>
  /** Ask the other bank about a transfer with no clear answer. */
  raiseDispute(sessionId: string, key: string): Promise<{ ref: string }>
}
