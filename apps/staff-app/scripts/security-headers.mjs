// The security headers the staff app sends on Vercel (scripts/vercel-output.mjs lays them into the
// routes). One place, read by the build and by tests (tests/server/securityHeaders.test.ts).
//
// The page policy is sent as Content-Security-Policy-Report-Only first: the browser reports what it
// would have blocked and blocks nothing, so a source missed here can't break the kiosk. Once a week
// passes with nothing unexpected reported, switch it to enforced (docs/DEPLOY_VERCEL.md).

import { createHash } from 'node:crypto'
import { MODEL_HOSTS } from './listening-policy.mjs'

/** Where an enforced switch would send reports: a small endpoint that counts, never keeps page content. */
export const REPORT_PATH = '/api/csp-report'

/** jsDelivr: Tesseract (the form reader, only when a form is uploaded) takes its worker script, its
 *  WebAssembly core and the English language file from here (tesseract.js 5 defaults, prepare.ts). */
const TESSERACT_HOST = 'https://cdn.jsdelivr.net'

/** How many inline scripts index.html has: the theme before first paint, and "browser too old". */
export const INLINE_SCRIPTS = 2

/** The inline scripts in index.html as CSP hashes. Browsers read a script's line endings as LF
 *  whatever the file has, so a file saved with CRLF (a Windows build) is hashed as LF. */
export function inlineScriptHashes(html) {
  const hashes = []
  for (const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    const text = m[1].replace(/\r\n?/g, '\n')
    hashes.push(`'sha256-${createHash('sha256').update(text).digest('base64')}'`)
  }
  return hashes
}

/** How many inline scripts the page has, counted from its tags (not by the pattern that hashes them). */
export function countInlineScripts(html) {
  const tags = html.match(/<script\b/gi)?.length ?? 0
  const external = html.match(/<script\b[^>]*\bsrc\s*=/gi)?.length ?? 0
  return tags - external
}

/**
 * The page policy, each source with its reason:
 *  script-src   this app; WebAssembly (on-device Whisper, Tesseract); jsDelivr for Tesseract's worker and core;
 *               the inline scripts in index.html by hash. No 'unsafe-inline'.
 *  worker-src   this app's own workers (listening, pdf.js) and blob: (Tesseract starts its worker from a blob).
 *  connect-src  this app's /api; Hugging Face and its download hosts (the on-device model, /try); jsDelivr (Tesseract's files).
 *  img-src, media-src  pages and recordings made in the browser (blob:, data:).
 *  style-src    inline style attributes (React) and the loader's style block.
 *  font-src     the app's own fonts (there are no outside fonts).
 *  frame-ancestors 'none'  nothing may embed the staff app (the website only links to it).
 */
export function pagePolicy(scriptHashes = []) {
  return [
    "default-src 'self'",
    `script-src 'self' 'wasm-unsafe-eval' ${TESSERACT_HOST} ${scriptHashes.join(' ')}`.trim(),
    "worker-src 'self' blob:",
    `connect-src 'self' ${TESSERACT_HOST} ${MODEL_HOSTS.join(' ')}`,
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `report-uri ${REPORT_PATH}`,
  ].join('; ')
}

/** Only the microphone, and only for this app. Everything else the app doesn't use is off. */
export const PERMISSIONS_POLICY = [
  'microphone=(self)',
  'camera=()',
  'geolocation=()',
  'payment=()',
  'usb=()',
  'serial=()',
  'bluetooth=()',
  'hid=()',
  'accelerometer=()',
  'gyroscope=()',
  'magnetometer=()',
  'display-capture=()',
  'browsing-topics=()',
].join(', ')

/** On every response (pages, files and the API). */
export const COMMON_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': PERMISSIONS_POLICY,
  'X-Frame-Options': 'DENY',
  // Cross-origin isolation: lets on-device listening (Whisper) use every core. COEP stays "credentialless"
  // so the model can still be fetched from Hugging Face.
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'credentialless',
}

/** The routes that set the headers, in order. All of them continue to the next route. */
export function headerRoutes(scriptHashes) {
  return [
    { src: '/(.*)', headers: COMMON_HEADERS, continue: true },
    // The page policy, on every page (not the API: its replies are data and files, with their own policies).
    { src: '^/(?!api/)(.*)$', headers: { 'Content-Security-Policy-Report-Only': pagePolicy(scriptHashes) }, continue: true },
  ]
}
