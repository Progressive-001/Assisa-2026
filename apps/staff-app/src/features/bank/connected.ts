// Is a real bank's own systems connected behind this server? None is today: the only bank Assisa can
// ask is the pretend one (pretendBank.ts), which belongs to the public demo. So nothing a real
// customer sees may say their complaint was looked into, or show a ticket, until the server says a
// bank is connected (its status answer, `bank.connected`). Not known, not said, or unreachable all
// mean "not connected": the honest answer when in doubt.

let connected = false

/** A real bank's systems are connected (the server said so). */
export const bankConnected = () => connected

export const setBankConnected = (on: boolean) => {
  connected = on
}

/** What the server's status answer says about a bank: connected only when it plainly says so. */
export function bankFromStatus(status: unknown): boolean {
  const bank = (status as { bank?: { connected?: unknown } } | null)?.bank
  return bank?.connected === true
}
