// What a failed reading may keep of the service's reply: a short text with anything that looks like a
// key taken out. Pure: used by read.mjs before it saves or prints an error.

/** The longest piece of a service reply kept. */
export const KEEP = 300

/** The text with API keys ("sk-..."), "Bearer ..." tokens and the key in use (when given) replaced by "[removed]", cut to KEEP letters. */
export function scrub(text: unknown, key?: string): string {
  let out = typeof text === 'string' ? text : ''
  if (key && key.length >= 6) out = out.split(key).join('[removed]')
  return out
    .replace(/Bearer\s+[^\s"',;]+/gi, 'Bearer [removed]')
    .replace(/sk-[A-Za-z0-9_\-*]{6,}/g, '[removed]')
    .slice(0, KEEP)
}
