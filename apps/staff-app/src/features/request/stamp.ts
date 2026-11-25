// A short mark of a value, the same on the console and on the server, so a save can say "this is what
// I thought you had" without sending it all back (server/requests.ts checks it; saved.ts sends it).
// Not a secret and not a signature: only a way to notice that a part changed on another screen.

/** The value as text, with an object's parts in a fixed order (so the same value always reads the same). */
function ordered(v: unknown): string {
  if (v === undefined) return ''
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? ''
  if (Array.isArray(v)) return `[${v.map((x) => (x === undefined ? 'null' : ordered(x))).join(',')}]`
  const o = v as Record<string, unknown>
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${ordered(o[k])}`)
    .join(',')}}`
}

/** The mark of a part that isn't there. */
export const NOT_THERE = '-'

/** The mark of a value (cyrb53 over its ordered text): equal values give equal marks. */
export function stampOf(v: unknown): string {
  if (v === undefined) return NOT_THERE
  const text = ordered(v)
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`
}

/** The same value (whatever order its parts are written in). */
export const sameValue = (a: unknown, b: unknown) => ordered(a) === ordered(b)
