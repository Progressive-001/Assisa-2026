// Writing an answer into a form's letter boxes, one character to a box, the way a careful person
// does by hand: a word is never split between two rows when it fits on one, a number or an email goes
// on one row when it can, and an address is shortened the usual way (STREET → ST) to fit. Used to
// write on the form (RealForm), and while asking (agent.ts), so a too-long answer is caught then.
import type { Box, FieldDef } from '../../types'

/** The boxes in rows, top to bottom, each row left to right (cells come row by row already). */
export function rowsOf(cells: Box[]): number[][] {
  const rows: number[][] = []
  cells.forEach((c, i) => {
    const row = rows[rows.length - 1]
    const first = row && cells[row[0]]
    if (first && Math.abs(c.y - first.y) < first.h * 0.5) row.push(i)
    else rows.push([i])
  })
  return rows
}

/** Short forms used on paper, for an address too long for its boxes. */
const SHORT: [RegExp, string][] = [
  [/\bSTREET\b/g, 'ST'],
  [/\bROAD\b/g, 'RD'],
  [/\bAVENUE\b/g, 'AVE'],
  [/\bCLOSE\b/g, 'CL'],
  [/\bCRESCENT\b/g, 'CRES'],
  [/\bESTATE\b/g, 'EST'],
  [/\bDRIVE\b/g, 'DR'],
  [/\bLANE\b/g, 'LN'],
  [/\bOPPOSITE\b/g, 'OPP'],
  [/\bJUNCTION\b/g, 'JCT'],
  [/\bNUMBER\b/g, 'NO'],
]

/** What goes in the boxes, before it is laid out: capitals, no accents, no commas between words;
 *  a date or a number as its digits only (12031990 in DD MM YYYY boxes); an email as it is. */
function plain(def: FieldDef, text: string, cells: number): string {
  if (def.kind === 'date') {
    const digits = text.replace(/\D/g, '')
    return cells === 6 && digits.length === 8 ? digits.slice(0, 4) + digits.slice(6) : digits
  }
  if (def.kind === 'phone' || def.kind === 'account') return text.replace(/\s/g, '')
  if (def.kind === 'email') return text.trim()
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/\s*[,;]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** One word or number laid out from the start of a row; words have a space between them. */
function layWords(words: string[], rows: number[][]): (string | undefined)[] | undefined {
  const out: (string | undefined)[] = []
  let r = 0
  let at = 0
  const put = (s: string) => [...s].forEach((ch, k) => (out[rows[r][at + k]] = ch))
  for (const word of words) {
    if (r >= rows.length) return undefined
    const gap = at === 0 ? 0 : 1
    if (at + gap + word.length <= rows[r].length) {
      at += gap
      put(word)
      at += word.length
      continue
    }
    // Not on this row: the next one, or split it if it is longer than a whole row.
    if (word.length <= (rows[r + 1]?.length ?? 0)) {
      r++
      at = 0
      put(word)
      at = word.length
      continue
    }
    let left = word
    if (at > 0) at += gap
    while (left) {
      if (r >= rows.length) return undefined
      const room = rows[r].length - at
      if (room <= 0) {
        r++
        at = 0
        continue
      }
      put(left.slice(0, room))
      at += Math.min(room, left.length)
      left = left.slice(room)
    }
  }
  return out
}

/** One character per box, in box order, or undefined if the answer doesn't fit. */
export function inBoxes(def: FieldDef, text: string, cells: Box[]): (string | undefined)[] | undefined {
  const rows = rowsOf(cells)
  const line = plain(def, text, cells.length)
  if (!line) return []
  const solid = def.kind === 'email' || def.kind === 'date' || def.kind === 'phone' || def.kind === 'account'
  if (solid) {
    // On one row if one is long enough (the first that is); otherwise straight on, box after box.
    const row = def.kind === 'date' ? undefined : rows.find((r) => r.length >= line.length)
    const order = row ?? rows.flat()
    if (line.length > order.length) return undefined
    const out: (string | undefined)[] = []
    ;[...line].forEach((ch, i) => (out[order[i]] = ch))
    return out
  }
  const words = (s: string) => s.split(' ').filter(Boolean)
  const laid = layWords(words(line), rows)
  if (laid || def.kind !== 'address') return laid
  let short = line
  for (const [long, abbr] of SHORT) short = short.replace(long, abbr)
  return layWords(words(short), rows) ?? layWords(words(short.replace(/\bSTATE\b/g, '').replace(/\s+/g, ' ').trim()), rows)
}

/** How many boxes there are for a detail written one character to a box (0 if it isn't). */
export const boxesFor = (def: FieldDef) => def.place?.cells?.length ?? 0

/** Whether an answer fits the detail's letter boxes (always, for a detail without them). */
export const fitsBoxes = (def: FieldDef, text: string) => !def.place?.cells?.length || !!inBoxes(def, text, def.place.cells)

/** An answer that doesn't fit (staff let it through): box after box, as much as there is room for. */
export function squeezed(def: FieldDef, text: string, cells: Box[]): string[] {
  return [...plain(def, text, cells.length)].slice(0, cells.length)
}
