// The routes of the Vercel deployment (.vercel/output/config.json), built by scripts/vercel-output.mjs
// and read by tests/server/securityHeaders.test.ts, so the tests see the routes that really ship.
// The order matters: Vercel runs them top to bottom, and the ones with `continue` pass on to the next.

import { LISTENING_POLICY, LISTENING_WORKER } from './listening-policy.mjs'
import { INLINE_SCRIPTS, countInlineScripts, headerRoutes, inlineScriptHashes } from './security-headers.mjs'

/** `indexHtml` is the built index.html: its inline scripts are allowed by hash in the page policy.
 *  Throws if the hashes are not exactly its inline scripts: a script left out would be blocked once the
 *  policy is enforced, and a hash for nothing would allow code that is not there. */
export function outputRoutes(indexHtml) {
  const hashes = inlineScriptHashes(indexHtml)
  const inline = countInlineScripts(indexHtml)
  if (hashes.length !== inline || inline !== INLINE_SCRIPTS) {
    throw new Error(
      `index.html has ${inline} inline script(s) and ${hashes.length} hash(es) were made; the policy expects ${INLINE_SCRIPTS}. ` +
        'If an inline script was added or removed on purpose, update INLINE_SCRIPTS in scripts/security-headers.mjs; otherwise move the script into a file.',
    )
  }
  return [
    ...headerRoutes(hashes),
    // The on-device listening thread may reach this app and Hugging Face (for the model) only.
    { src: LISTENING_WORKER, headers: { 'Content-Security-Policy': LISTENING_POLICY }, continue: true },
    // Her recordings (public/voice): generic lines and pieces, nothing of anyone's, so a tablet may
    // keep them (a day, then checked again in the background). Their list is checked every time.
    { src: '^/voice/\\w+\\.(pcm|adpcm)$', headers: { 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' }, continue: true },
    { src: '^/voice/index\\.json$', headers: { 'Cache-Control': 'no-cache' }, continue: true },
    // The install-as-app manifest, with the type phones expect.
    { src: '^/manifest\\.webmanifest$', headers: { 'Content-Type': 'application/manifest+json' }, continue: true },
    { src: '^/api/(.*)$', dest: '/api?__path=$1' },
    { handle: 'filesystem' },
    // The form-first app is a second SPA mounted under /form-first. Once real assets have been
    // served by the filesystem, route its deep links (/form-first/try and /form-first/staff) to
    // its own index, not the staff app's index.html.
    { src: '^/form-first(?:/.*)?$', dest: '/form-first/index.html' },
    // The app's own pages (/try, /requests…) are all index.html.
    { src: '/(.*)', dest: '/index.html' },
  ]
}
