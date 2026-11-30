// Form-first: the customer sees the form, not a chat.
//
// The agreed redesign (docs: "the form is the screen") turns the customer's side of the kiosk into
// the bank's form itself: the form fills the screen, answers appear in the fields, and the words
// move underneath as a caption rather than a conversation. That is a large change to a screen a
// pilot will depend on, so it is behind a switch: a branch that would rather not change anything
// keeps today's layout, and the two can be compared on the same build.
//
// How it is set:
//   VITE_FORM_FIRST=1   the form-first layout, everywhere
//   VITE_FORM_FIRST=0   today's layout, everywhere
//   (left out)          the form-first layout
//
// It defaults to ON. It did not, at first, and that was a mistake worth recording: the design that
// ships by default is the one most people will ever see, so a flag that defaults to the old screen
// means the new one is only ever seen by someone who knows to ask for it. The old layout is still
// one `?form=0` — or one deployment setting — away, which is what the switch is for.
//
// A visitor can also choose it for their own visit in the demo, by adding `?form=1` (or `?form=0`)
// to the address — no deploy, so it can be looked at on the real thing, on a real phone, now.
// The address wins over the deployment setting, because it is the more specific instruction.

/** What a deployment says, and what an address can say over it. */
export type FormFirst = boolean

const ASKED = 'form'

/** `1`, `on`, `yes`, `true` — anything else is off. */
function fromText(value: string | null | undefined): boolean | undefined {
  if (value === null || value === undefined || value === '') return undefined
  return ['1', 'on', 'yes', 'true'].includes(value.trim().toLowerCase())
}

/** The deployment's setting, from VITE_FORM_FIRST. */
export function formFirstFromEnv(env: Record<string, unknown> = import.meta.env): FormFirst {
  return fromText(typeof env.VITE_FORM_FIRST === 'string' ? env.VITE_FORM_FIRST : undefined) ?? true
}

/** The address's own choice (`?form=1`), if it made one. */
export function formFirstFromUrl(search: string): FormFirst | undefined {
  return fromText(new URLSearchParams(search).get(ASKED))
}

/**
 * What this visit uses: the address's choice if it made one, otherwise the deployment's.
 * Pure, so it can be tested without a browser.
 */
export function formFirstNow(search: string, env: Record<string, unknown> = import.meta.env): FormFirst {
  return formFirstFromUrl(search) ?? formFirstFromEnv(env)
}

/** For the screens: the same answer, read from the live address. */
export function useFormFirst(): FormFirst {
  return formFirstNow(typeof window === 'undefined' ? '' : window.location.search)
}
