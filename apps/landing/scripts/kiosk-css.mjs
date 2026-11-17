// The staff app's own stylesheet, scoped for the landing page's "Watch it fill the form" stage.
//
// The demo in that section is the real /try screen — the staff app's own components, mounted in the
// landing page — so it wears the staff app's own CSS, not a copy of it. That stylesheet is global
// (it sets tokens on `:root`, styles `body`, `.kiosk`, `.kb-*` and so on), so mounting it as-is
// would repaint the whole landing page. This script writes the same rules out under one scope
// class, `.sk-scope` — the box the kiosk is drawn in. `:root` becomes the scope box itself, so the
// tokens and page defaults land on that box and inherit into everything inside it.
//
// Two things a page inside a page needs, and the kiosk asks for because it is built for a tablet:
//   · `100dvh`/`100vh` become the scope box's own height, so the kiosk fills the stage rather than
//     the browser window;
//   · `position: fixed` becomes `position: absolute`, so an overlay (Exit's "leave?", "Cleared")
//     covers the stage rather than the whole landing page;
//   · the kiosk's own breakpoints measure the stage's box, not the browser window. The page inside is a
//     tablet whatever size the visitor's window is, so `(min-width: 1100px)` has to mean "the stage is
//     at least 1100px wide". Left as window queries, a phone-width window collapsed the demo into its
//     phone layout (no welcome picture, no side-by-side form), and a window shorter than 840px hid
//     parts of the welcome — in the very section meant to show it. Width and height conditions become
//     container queries on `.sk-scope` (the box the demo is drawn in); motion and pointer preferences
//     stay `@media`, because those are about the visitor, not the box.
//
// Run it after changing the staff app's styles: `npm run kiosk:css` in apps/landing.

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import postcss from 'postcss'
import { formatCss } from '../../../scripts/css-format.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const SOURCE = resolve(root, 'staff-app/src/styles/index.css')
const OUT = resolve(here, '../src/styles/home/kiosk-real.css')
const SCOPE = '.sk-scope'

/** The container the demo measures its own size against (set on `.sk-scope` by kiosk-stage.css). */
const CONTAINER = 'kiosk'

/** A size condition, or null when the query is not (only) about the box's size. */
const SIZE = /^(min|max)-(width|height|aspect-ratio)$/i

/** Nesting at-rules: their rules are scoped like any other. */
const NESTING = /^(media|supports|layer|container|document|scope|starting-style)$/i
/** At-rules with no ordinary selectors: left exactly as they are. */
const OPAQUE = /^(-webkit-)?keyframes|^(font-face|page|counter-style|property|font-palette-values|position-try)$/i

/** One selector, rewritten for inside the scope. */
export function scopeSelector(selector) {
  const s = selector.trim()
  if (!s) return null
  // The strip behind a phone's status bar: a page inside a page has no status bar.
  if (/^(:root|html)?\s*body::before$/i.test(s)) return null
  if (/^(:root|html)::before$/i.test(s)) return null
  const head = s.match(/^(:root|html|body)/i)
  if (head) {
    const rest = s.slice(head[1].length)
    return `${SCOPE}${rest}`.replace(/\s+/g, ' ').trim()
  }
  return `${SCOPE} ${s}`
}

/** A mounted page's fixed things (overlays, the cleared notice) cover the stage, not the browser. */
const toBoxPosition = (decl) => {
  if (decl.prop === 'position' && decl.value.trim() === 'fixed') decl.value = 'absolute'
}

/** `100dvh` and `100vh` are the stage's box here, not the browser's window. */
const toBoxHeight = (value) => value.replace(/\b100(?:d|s|l)?vh\b/g, 'var(--sk-height)')

/**
 * One `@media` rewritten for the box, or null to leave it as it is. A query made only of width and
 * height conditions becomes a container query on the demo's own box (one container query per comma
 * list, as a media query's list is read the same way); anything else (motion, pointer, colour) stays
 * a media query, because it is about the visitor, not the box.
 */
function stageQuery(params) {
  // A comma list is an OR: each part becomes its own container query.
  const list = params.split(/\s*,\s*/).map((part) => {
    const conditions = part.split(/\s+and\s+/i).map((c) => c.trim())
    const sized = conditions.every((c) => SIZE.test(c.replace(/^\(|\)$/g, '').split(':')[0].trim()))
    return sized ? { sized: true, part } : { sized: false }
  })
  if (!list.every((q) => q.sized)) return null
  return { parts: list.map((q) => `${CONTAINER} ${q.part}`) }
}

function walk(container) {
  container.each((node) => {
    const at = node.type === 'atrule' ? node : null
    if (at) {
      if (at.name.toLowerCase() === 'media' && node.nodes) {
        const q = stageQuery(at.params)
        if (q?.parts.length === 1) {
          // `@media (min-width: 1100px)` → `@container kiosk (min-width: 1100px)`
          at.name = 'container'
          at.params = q.parts[0]
        } else if (q) {
          // A comma list is an OR. One container query per part, each with the same rules (a
          // container query's own comma list isn't read everywhere yet).
          const queries = q.parts.map((part) => {
            const copy = node.clone()
            copy.name = 'container'
            copy.params = part
            return copy
          })
          node.replaceWith(...queries)
          queries.forEach((copy) => walk(copy))
          return
        }
      }
      if (NESTING.test(at.name)) walk(node)
      else if (!OPAQUE.test(at.name) && node.nodes) walk(node)
      return
    }
    if (node.type !== 'rule') return
    const parts = node.selectors.map(scopeSelector).filter((x) => !!x)
    if (!parts.length) {
      node.remove()
      return
    }
    node.selector = parts.join(',\n')
    node.each((child) => child.type === 'decl' && toBoxPosition(child))
    if (node.nodes) walk(node)
  })
}

/** Inline every `@import` (the staff app's stylesheet is a list of them), so the rules are here. */
function inlineImports(css, from) {
  return css.replace(/@import\s+["']([^"']+)["'];?/g, (_, href) => {
    const file = resolve(dirname(from), href)
    return inlineImports(readFileSync(file, 'utf8'), file)
  })
}

const source = inlineImports(readFileSync(SOURCE, 'utf8'), SOURCE)
const parsed = postcss.parse(source, { from: SOURCE })
walk(parsed)
parsed.walkDecls((decl) => {
  if (/\b100(?:d|s|l)?vh\b/.test(decl.value)) decl.value = toBoxHeight(decl.value)
})

// Written already formatted: the stylesheet check (`npm run format:css -- --check`) runs over
// everything in apps/*/src/styles, and a generated file that arrived unformatted failed it.
const out = formatCss(`/* GENERATED by apps/landing/scripts/kiosk-css.mjs, from apps/staff-app/src/styles/index.css.
   Do not edit by hand: run \`npm run kiosk:css\` in apps/landing after changing the staff app's styles.

   The staff app's own stylesheet, scoped to ${SCOPE}. The "Watch it fill the form" stage draws the
   real /try screen inside that box: the same CSS, the same tokens and the same components the demo
   itself uses, so the section can never drift from the product it is showing. */

${parsed.toString()}
`)
writeFileSync(OUT, out)
console.log(`${OUT} <- ${SOURCE} (${Math.round(out.length / 1024)} kB)`)
