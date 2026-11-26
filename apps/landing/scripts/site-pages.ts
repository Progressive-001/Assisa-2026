// One HTML file per page, each with its own <head>.
//
// The site is one app, but a link to it is read by programs that never run the app: the ones that
// draw a preview when a link is shared (WhatsApp, LinkedIn, X, Slack, iMessage) and search engines'
// first pass. They read the HTML they are sent and nothing else. So when the site is built, this
// writes a copy of index.html for every page in the list (src/data/pages.ts) whose <head> already has
// that page's title, description, canonical link and share-preview tags. The body is the same app in
// every copy; it draws the page the address names. vercel.json serves /pilot from pilot.html
// ("cleanUrls").
//
// Each copy also asks the browser to start fetching its page's own code at once (modulepreload),
// instead of waiting for the app to start and ask for it.
//
// It also writes 404.html, which the server sends (with the status "404") for any address that is
// not a page, and robots.txt and sitemap.xml, from the same list and the one address in
// src/data/site.ts.
//
// In development the same <head> is written into the page as it is served, so it can be checked
// without building.

import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { normalizePath, type Plugin } from 'vite'
import { NOT_FOUND_PAGE, SCREEN_FILES, SITE_PAGES, findSitePage, type SitePage } from '../src/data/pages.ts'
import { SHARE_IMAGE, SITE_NAME, SITE_ORIGIN } from '../src/data/site.ts'

/** The part of index.html's <head> that is each page's own: everything between these two marks. */
const HEAD = /<!--page-head-->[\s\S]*?<!--\/page-head-->/

const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** A page's full address. */
export const addressOf = (page: SitePage) => `${SITE_ORIGIN}${page.path === '/' ? '/' : page.path}`

/** The lines of <head> that are a page's own. A page that is not in the list is "not found". */
export function headOf(page: SitePage, indent = '    ') {
  const known = SITE_PAGES.includes(page)
  const title = esc(page.title)
  const description = esc(page.description)
  const lines = [`<title>${title}</title>`]
  if (!known) {
    // Not a page: nothing to preview, and nothing for a search engine to list.
    lines.push('<meta name="robots" content="noindex" />')
    return lines.join(`\n${indent}`)
  }
  const address = esc(addressOf(page))
  const image = esc(`${SITE_ORIGIN}${SHARE_IMAGE.path}`)
  const alt = esc(SHARE_IMAGE.alt)
  lines.push(
    `<meta name="description" content="${description}" />`,
    `<link rel="canonical" href="${address}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:site_name" content="${esc(SITE_NAME)}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${address}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:type" content="${SHARE_IMAGE.type}" />`,
    `<meta property="og:image:width" content="${SHARE_IMAGE.width}" />`,
    `<meta property="og:image:height" content="${SHARE_IMAGE.height}" />`,
    `<meta property="og:image:alt" content="${alt}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="twitter:image" content="${image}" />`,
    `<meta name="twitter:image:alt" content="${alt}" />`,
  )
  return lines.join(`\n${indent}`)
}

/** Where a page's file goes in the built site: "/" is index.html, "/pilot" is pilot.html. */
const fileOf = (page: SitePage) => (page.path === '/' ? 'index.html' : `${page.path.slice(1)}.html`)

const sitemap = () =>
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...SITE_PAGES.map((page) => `  <url><loc>${esc(addressOf(page))}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n')

const robots = () => ['User-agent: *', 'Allow: /', '', `Sitemap: ${SITE_ORIGIN}/sitemap.xml`, ''].join('\n')

/**
 * The Content-Security-Policy in vercel.json, checked against what was just built.
 *
 * The policy is a fixed line in a settings file, and two things it must name are decided elsewhere:
 *   · the small script written into index.html (it sets the theme before the page draws) is allowed
 *     by its fingerprint, so changing one character of that script changes the fingerprint;
 *   · the contact form posts to the staff app, whose address is this deployment's VITE_STAFF_APP_URL.
 * If either has drifted, the browser would silently refuse the script (the wrong theme, no hero
 * preload) or the form (it could not send). So the build stops instead, and says what to change.
 * Returns the problems found, in plain words.
 */
export function policyProblems(shell: string, vercelJson: string, staffAppUrl: string | undefined) {
  const settings = JSON.parse(vercelJson) as { headers?: { headers: { key: string; value: string }[] }[] }
  const policy = settings.headers?.flatMap((rule) => rule.headers).find((header) => header.key === 'Content-Security-Policy')?.value
  if (!policy) return ['vercel.json has no Content-Security-Policy header.']
  const part = (name: string) => policy.split(';').map((p) => p.trim()).find((p) => p.startsWith(`${name} `)) ?? ''
  const problems: string[] = []
  // A browser reads a script's text with plain line endings, whatever the file on disk has.
  const inline = [...shell.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1].replace(/\r\n?/g, '\n'))
  for (const code of inline) {
    const print = `'sha256-${createHash('sha256').update(code).digest('base64')}'`
    if (!part('script-src').includes(print)) problems.push(`The script inside index.html has changed: put ${print} in script-src in vercel.json, in place of the old 'sha256-…'.`)
  }
  if (staffAppUrl && /^https?:/i.test(staffAppUrl)) {
    const origin = new URL(staffAppUrl).origin
    if (!part('connect-src').split(' ').includes(origin)) problems.push(`The contact form posts to ${origin} (VITE_STAFF_APP_URL), which connect-src in vercel.json does not allow: add it there.`)
  }
  return problems
}

/** What the build knows about one of its script files. */
type Chunk = { type: 'chunk'; fileName: string; facadeModuleId?: string | null; moduleIds?: string[]; imports: string[] }

export function sitePages(): Plugin {
  let out = ''
  let base = '/'
  let root = ''
  let staffAppUrl: string | undefined
  return {
    name: 'assisa-site:pages',
    configResolved(config) {
      root = config.root
      out = resolve(config.root, config.build.outDir)
      base = config.base
      staffAppUrl = config.env.VITE_STAFF_APP_URL as string | undefined
    },

    // Development only: the page asked for gets its own <head>, as the built files will have.
    transformIndexHtml(html, ctx) {
      if (!ctx.server) return html
      const path = (ctx.originalUrl ?? ctx.path).split(/[?#]/)[0].replace(/\/+$/, '') || '/'
      return html.replace(HEAD, headOf(findSitePage(path) ?? NOT_FOUND_PAGE))
    },

    // The build: index.html is on disk by now. Write every page's copy of it, and the two lists.
    writeBundle(_options, bundle) {
      const shell = readFileSync(join(out, 'index.html'), 'utf8')
      if (!HEAD.test(shell)) this.error('index.html has lost its <!--page-head--> … <!--/page-head--> marks: every page would share one title.')

      const problems = policyProblems(shell, readFileSync(join(root, 'vercel.json'), 'utf8'), staffAppUrl)
      if (problems.length) this.error(['The security policy in vercel.json no longer fits the site.', ...problems].join('\n'))

      const chunks = Object.values(bundle).filter((file): file is typeof file & Chunk => file.type === 'chunk')
      const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]))
      /** The script files a screen needs, the screen's own first, less what index.html already loads. */
      const scriptsOf = (page: SitePage) => {
        const wanted = `/src/ui/screens/${SCREEN_FILES[page.screen]}.tsx`
        const is = (id?: string | null) => !!id && normalizePath(id).endsWith(wanted)
        const own = chunks.find((chunk) => is(chunk.facadeModuleId)) ?? chunks.find((chunk) => chunk.moduleIds?.some(is))
        if (!own) this.error(`No built file found for the screen ${SCREEN_FILES[page.screen]} (page ${page.path}): check SCREEN_FILES in src/data/pages.ts.`)
        const seen = new Set<string>()
        const walk = (name: string) => {
          if (seen.has(name)) return
          seen.add(name)
          byName.get(name)?.imports.forEach(walk)
        }
        walk(own.fileName)
        return [...seen].filter((name) => !shell.includes(`${base}${name}"`))
      }

      const write = (page: SitePage) => {
        const preloads = scriptsOf(page).map((name) => `<link rel="modulepreload" crossorigin href="${base}${name}" />`)
        const html = shell.replace(HEAD, [headOf(page), ...preloads].join('\n    '))
        const file = join(out, fileOf(page))
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, html)
      }
      SITE_PAGES.forEach(write)
      // Any other address: Vercel answers with this file and the status "404 Not Found". It is the
      // same app, which draws its "not found" screen for an address it does not know.
      write(NOT_FOUND_PAGE)

      writeFileSync(join(out, 'sitemap.xml'), sitemap())
      writeFileSync(join(out, 'robots.txt'), robots())
    },
  }
}
