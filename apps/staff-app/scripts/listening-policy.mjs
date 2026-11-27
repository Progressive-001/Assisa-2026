// What the on-device listening thread (src/features/voice/stt/whisper.worker.ts) may reach, sent with
// that thread's own file (scripts/vercel-output.mjs). It may load code only from this app, and fetch
// only from this app and from Hugging Face, the model's public home (the model's files are served
// from huggingface.co, which hands large files to its own download hosts under hf.co). Nothing else:
// the thread holds the customer's recording, and this is what makes sure it can't send it anywhere.

export const MODEL_HOSTS = ['https://huggingface.co', 'https://*.huggingface.co', 'https://*.hf.co']

export const LISTENING_POLICY = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  `connect-src 'self' ${MODEL_HOSTS.join(' ')}`,
].join('; ')

/** The listening thread's file, as the build names it (dist/assets/whisper.worker-<hash>.js). */
export const LISTENING_WORKER = String.raw`^/assets/whisper\.worker-[^/]+\.js$`
