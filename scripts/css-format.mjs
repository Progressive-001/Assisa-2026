// The one way this project writes CSS: one property per line, each kept whole on its line,
// two-space indents, one selector per line.
//
// Shared so that anything which *generates* a stylesheet can pass it through the same formatting the
// stylesheet check enforces. `apps/landing/scripts/kiosk-css.mjs` writes `kiosk-real.css` and does
// exactly that: without it, running the generator after the formatting step left the committed file
// unformatted, and CI's check failed on a stylesheet nobody had edited by hand.
import postcss from 'postcss'

const INDENT = '  '

/** Joins a value written over several lines into one line, with one space after each comma. */
const oneLine = (text) => text.replace(/\s*\n\s*/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim()
const tidyValue = (value) => {
  const v = oneLine(value)
  return /["']|url\(/i.test(v) ? v : v.replace(/\s*,\s*/g, ', ')
}

function layout(parent, depth) {
  parent.each((node, i) => {
    const before = node.raws.before ?? ''
    const sameLine = i > 0 && node.type === 'comment' && !before.includes('\n')
    const blankLine = i > 0 && /\n[ \t]*\n/.test(before)
    node.raws.before = sameLine ? ' ' : (i === 0 && depth === 0 ? '' : '\n') + (blankLine ? '\n' : '') + INDENT.repeat(depth)

    if (node.type === 'decl') {
      node.raws.between = ': '
      if (node.raws.value) node.raws.value.raw = tidyValue(node.raws.value.raw)
      node.value = tidyValue(node.value)
      if (node.raws.value) node.raws.value.value = node.value
      if (node.important) node.raws.important = ' !important'
    } else if (node.type === 'rule') {
      node.selector = postcss.list.comma(oneLine(node.selector)).join(`,\n${INDENT.repeat(depth)}`)
      node.raws.between = ' '
    } else if (node.type === 'atrule') {
      node.params = oneLine(node.params)
      node.raws.afterName = node.params ? ' ' : ''
      node.raws.between = node.nodes ? ' ' : ''
    }
    if (node.nodes) {
      node.raws.after = '\n' + INDENT.repeat(depth)
      node.raws.semicolon = true
      layout(node, depth + 1)
    }
  })
}

/** The stylesheet, written the way this project writes CSS. */
export function formatCss(css) {
  const root = postcss.parse(css)
  layout(root, 0)
  root.raws.semicolon = true
  root.raws.after = '\n'
  return root.toString()
}
