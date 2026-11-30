// The form-first kiosk: the bank's form is the screen (docs/PAPER_ON_SCREEN.md).
//
// A switch, because it replaces the customer's whole screen and a pilot may depend on it. The same
// shape as every other switch here: a deployment sets it, and an address can set it for one visit so
// it can be looked at on the real thing, on a real phone, without a deploy.
//
//   VITE_PAPER_FIRST=1   the form is the screen
//   VITE_PAPER_FIRST=0   today's kiosk, everywhere
//   (left out)           today's kiosk — until the stages have been screened
//
// It defaults to OFF while the stages are being shown. It is not a feature nobody asked for: the
// customer asked for it, so it is built, screened, and then turned on deliberately rather than by
// accident.

const ASKED = 'paper'

/** `1`, `on`, `yes`, `true` — anything else is off. */
function fromText(value: string | null | undefined): boolean | undefined {
  if (value === null || value === undefined || value === '') return undefined
  return ['1', 'on', 'yes', 'true'].includes(value.trim().toLowerCase())
}

/** The deployment's setting, from VITE_PAPER_FIRST. */
export function paperFirstFromEnv(env: Record<string, unknown> = import.meta.env): boolean {
  return fromText(typeof env.VITE_PAPER_FIRST === 'string' ? env.VITE_PAPER_FIRST : undefined) ?? false
}

/** What this visit uses: the address's choice if it made one, otherwise the deployment's. */
export function paperFirstNow(search: string, env: Record<string, unknown> = import.meta.env): boolean {
  const asked = fromText(new URLSearchParams(search).get(ASKED))
  return asked ?? paperFirstFromEnv(env)
}

/** For the screens: the same answer, read from the live address. */
export function usePaperFirst(): boolean {
  return paperFirstNow(typeof window === 'undefined' ? '' : window.location.search)
}
