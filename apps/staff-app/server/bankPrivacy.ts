// Bank Privacy Mode: in a bank, a customer's words and details stay on the device and this server.
//
// What it means for a signed-in session (staff, the branch kiosk, the passcode, this machine), each
// part refused HERE, on the server, so a changed or out-of-date browser can't go round it:
//   · listening   /api/stt refuses: no recording is passed on to a speech service. The browser
//                 listens on the device (Whisper), or the customer types or taps.
//   · conversation   /api/converse (converse.ts, on unless PRIVATE_REPLIES=off): where her rules
//                 can't answer, a reply is written from a DE-IDENTIFIED sentence (placeholders, no
//                 values) and the form's labels and states; checked and signed before it is voiced.
//   · understanding  /api/understand refuses: no sentence is passed on to a model. Assisa's own
//                 rules read every answer, on the device.
//   · speaking    /api/tts says only approved fixed lines (approvedLines.ts): nothing with a
//                 customer's name, amount, date, number or address in it. Those are shown on the
//                 screen, and she says a safe fixed line in their place, in the same one voice.
//
// Two settings (Vercel's Environment Variables, or .env.local on a laptop):
//   BANK_PRIVACY   on | off. Left out: on wherever staff accounts are set up (STAFF_ACCOUNTS: a
//                  bank's own deployment), off otherwise (a laptop, the public demo site).
//   GUEST_DEMO     on | off. "Try the demo" (/try), whose visitors use the outside services with
//                  made-up details. Left out: off wherever Bank Privacy Mode is on, on otherwise.
//                  It is off there because being a guest is something a browser says about itself:
//                  with the demo open, a changed browser on the bank's tablet could call itself a
//                  guest. Turn it on only where no customer uses that address.
//
// A request that carries a valid staff session (or the right passcode) is never a guest's, whatever
// it says about itself.

export type PrivacyKeys = {
  /** BANK_PRIVACY: true (on), false (off); undefined: on with staff accounts. */
  bankPrivacy?: boolean
  /** GUEST_DEMO: true (on), false (off); undefined: off in Bank Privacy Mode. */
  guestDemo?: boolean
  /** Staff accounts are set up (staffAuth.ts). */
  staff?: unknown
}

const onOff = (value: string | undefined) => (value === 'on' ? true : value === 'off' ? false : undefined)

/** The two settings, as written in the environment (anything but on/off counts as left out). */
export const privacyFromEnv = (env: Record<string, string | undefined>): Pick<PrivacyKeys, 'bankPrivacy' | 'guestDemo'> => ({
  bankPrivacy: onOff(env.BANK_PRIVACY),
  guestDemo: onOff(env.GUEST_DEMO),
})

/** Is this deployment in Bank Privacy Mode? */
export const bankPrivacy = (keys: PrivacyKeys) => keys.bankPrivacy ?? !!keys.staff

/** May "Try the demo" visitors use this deployment's outside services? */
export const guestDemoOpen = (keys: PrivacyKeys) => keys.guestDemo ?? !bankPrivacy(keys)

/** What a refused request is told (the browser then listens, understands or speaks on the device). */
export const ON_DEVICE = 'on-device'
export const DEMO_OFF = 'The demo is switched off on this deployment'
