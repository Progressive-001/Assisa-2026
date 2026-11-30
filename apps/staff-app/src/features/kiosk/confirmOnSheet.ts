// Stage three: the read-back is the form itself.
//
// With form-first, the conversation's scrollback is hidden — which includes the read-back card that
// normally asks "Is this correct?" and takes Yes / Change. That card cannot simply be deleted: it is
// where a plain yes confirms, and "only a plain yes confirms" is a standing rule of this product.
//
// So in form-first the form sheet itself asks, in the same words, and the same yes is taken by the
// same handler. Nothing about the conversation changes: this only decides *where the question is
// drawn*, not what it means.
//
// Its own switch, separate from the layout one, so the sheet can be put back without touching the
// rest of form-first: VITE_FORM_FIRST_CONFIRM=1 (or ?confirm=0 to refuse it on a normal build).

const ASKED = 'confirm'

function fromText(value: string | null | undefined): boolean | undefined {
  if (value === null || value === undefined || value === '') return undefined
  return ['1', 'on', 'yes', 'true'].includes(value.trim().toLowerCase())
}

export function confirmOnSheetFromEnv(env: Record<string, unknown> = import.meta.env): boolean {
  return fromText(typeof env.VITE_FORM_FIRST_CONFIRM === 'string' ? env.VITE_FORM_FIRST_CONFIRM : undefined) ?? true
}

export function confirmOnSheetFromUrl(search: string): boolean | undefined {
  return fromText(new URLSearchParams(search).get(ASKED))
}

/** The address wins over the deployment, as everywhere else. */
export function confirmOnSheetNow(search: string, env: Record<string, unknown> = import.meta.env): boolean {
  return confirmOnSheetFromUrl(search) ?? confirmOnSheetFromEnv(env)
}

export function useConfirmOnSheet(): boolean {
  return confirmOnSheetNow(typeof window === 'undefined' ? '' : window.location.search)
}
