// Writing answers on the real form's pages: where a box sits, how large the writing is, what is
// written, and the pages' images (fetched with the staff member's sign-in). Used by RealForm and
// the place editor.
import { useEffect, useState, type CSSProperties } from 'react'
import { useStore } from '../../app/store'
import { pageUrl } from './formsApi'
import { display } from '../request/fields'
import { isHidden, onScreen } from '../kiosk/reveal'
import { formatMoney } from '../../lib/format'
import type { Box, FieldDef, FieldValue, Workflow } from '../../types'

/** A box's place on the page, in percent. */
export const at = (b: Box): CSSProperties => ({ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` })

/**
 * A size of writing that fits the box: by its height, smaller for a long answer in a short box.
 * In units of the page's width (the page is a size container), so it scales with the page.
 *
 * The writing is in a hand (Caveat, ui "the form is the screen"), and a hand takes more room per
 * letter than the printed sans: a name that fitted a box in 22px of Plex overruns it in 22px of
 * Caveat. `per` is the width one letter is taken to need, in ems, so the fit measures the writing
 * that is actually there.
 */
export function fit(b: Box, ratio: number, text: string, tall = false): string {
  const byHeight = b.h * ratio * 100 * (tall ? 0.17 : 0.62)
  const room = (b.w * 100) / (Math.max(text.length, 1) * 0.72)
  const size = tall ? byHeight : Math.max(Math.min(byHeight, room), byHeight * 0.4)
  return `${size.toFixed(3)}cqw`
}

/** A date as written on a paper form: 12/03/1990. */
const paperDate = (iso: string) => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso
}

/** What is written in a box: the answer, as on paper (nothing for a detail the customer skipped). */
export function written(def: FieldDef, v?: FieldValue): string {
  if (!v?.value || v.skipped) return ''
  if (def.kind === 'date') return paperDate(v.value)
  if (def.kind === 'money') return formatMoney(v.value)
  return display(def, v)
}

/** What is written in a box on the kiosk's screen, a public one: a private detail is written masked,
 *  the same way as on the read-back card (features/kiosk/reveal.ts), unless the customer has asked
 *  to see their details (`hide` is then false). Everything else is written as on paper. */
export function writtenOnScreen(def: FieldDef, v: FieldValue | undefined, hide: boolean): string {
  return hide && isHidden(def, v) ? onScreen(def, v, false) : written(def, v)
}

const sameWords = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `

/** The options to tick for an answer: the one chosen, or every one named ("Savings and Current"). */
export function tickedFor(ticks: Record<string, unknown>, value: string): string[] {
  if (value in ticks) return [value]
  const said = sameWords(value)
  return Object.keys(ticks).filter((o) => sameWords(o).trim() && said.includes(sameWords(o)))
}

/** A name split into the form's name boxes: first name first, surname last, the rest between. */
export function nameParts(name: string): Record<'first' | 'surname' | 'other', string> {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length < 2) return { first: words[0] ?? '', surname: '', other: '' }
  return { first: words[0], surname: words[words.length - 1], other: words.slice(1, -1).join(' ') }
}

/** The pages' images, fetched with the staff member's sign-in. */
export function usePages(form: Workflow): (string | undefined)[] {
  const { session } = useStore()
  const count = form.pages?.length ?? 0
  const [urls, setUrls] = useState<(string | undefined)[]>([])
  useEffect(() => {
    if (!session || !count) return
    let live = true
    for (let n = 1; n <= count; n++) {
      pageUrl(session, form.id, n)
        .then((url) => live && setUrls((all) => Object.assign([...all], { [n - 1]: url })))
        .catch(() => {})
    }
    return () => {
      live = false
    }
  }, [session, form.id, count])
  return urls
}
