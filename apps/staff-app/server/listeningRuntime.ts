// The WebAssembly that on-device listening runs on (ONNX Runtime, from @huggingface/transformers),
// served by this app itself at /models/ort/ on every build, so a deployment made straight from
// GitHub can listen on the device with nothing put in place by hand, and the listening thread never
// fetches code from a public CDN (src/features/voice/stt/whisper.worker.ts).
//
// `vite build` copies the two files into dist/models/ort/ (unless public/models/ort already has
// them, from `npm run listen:model`); `vite` and `vite preview` serve them from node_modules.

import { copyFileSync, createReadStream, existsSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import type { Plugin } from 'vite'

export const RUNTIME_FILES = ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'] as const
const AT = '/models/ort/'

/** Where @huggingface/transformers keeps the files on this machine. */
export function runtimeDir(): string {
  const main = createRequire(import.meta.url).resolve('@huggingface/transformers')
  for (const dir of [join(dirname(main), '..', 'dist'), dirname(main)]) if (existsSync(join(dir, RUNTIME_FILES[1]))) return dir
  throw new Error('The listening runtime (ort-wasm-simd-threaded.jsep.wasm) is not in node_modules: run npm install.')
}

const TYPES: Record<string, string> = { mjs: 'text/javascript', wasm: 'application/wasm' }

export function listeningRuntime(): Plugin {
  let outDir = 'dist'
  let publicDir = 'public'
  const serve: NonNullable<Plugin['configureServer']> = (server) => {
    server.middlewares.use((req, res, next) => {
      const name = (req.url ?? '').split('?')[0].slice(AT.length)
      if (!(req.url ?? '').startsWith(AT) || !(RUNTIME_FILES as readonly string[]).includes(name)) return next()
      res.setHeader('Content-Type', TYPES[name.split('.').pop()!])
      createReadStream(join(runtimeDir(), name)).pipe(res)
    })
  }
  return {
    name: 'assisa-listening-runtime',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
      publicDir = config.publicDir || ''
    },
    configureServer: serve,
    configurePreviewServer: serve as NonNullable<Plugin['configurePreviewServer']>,
    writeBundle() {
      const from = runtimeDir()
      const to = join(outDir, 'models', 'ort')
      mkdirSync(to, { recursive: true })
      for (const f of RUNTIME_FILES) if (!(publicDir && existsSync(join(publicDir, 'models', 'ort', f)))) copyFileSync(join(from, f), join(to, f))
    },
  }
}
