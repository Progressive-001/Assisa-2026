// Formats the stylesheets in apps/*/src/styles the way this project writes CSS:
// one property per line, each kept whole on its line, two-space indents, one selector per line.
//
//   npm run format:css            rewrite the files
//   npm run format:css -- --check list files that need formatting (exit code 1 if any)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import postcss from 'postcss'

const INDENT = '  '
const check = process.argv.includes('--check')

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

export function formatCss(css) {
  const root = postcss.parse(css)
  layout(root, 0)
  root.raws.semicolon = true
  root.raws.after = '\n'
  return root.toString()
}

const files = readdirSync('apps', { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .flatMap((d) => {
    const dir = join('apps', d.name, 'src', 'styles')
    try {
      return readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.css')).map((f) => join(dir, f))
    } catch {
      return []
    }
  })

let changed = 0
for (const file of files) {
  const before = readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
  const after = formatCss(before)
  if (after === before) continue
  changed++
  if (check) console.log(`needs formatting: ${file}`)
  else writeFileSync(file, after)
}
console.log(check ? `${changed} of ${files.length} files need formatting` : `formatted ${changed} of ${files.length} files`)
if (check && changed) process.exit(1)
