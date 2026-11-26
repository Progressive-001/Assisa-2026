import { decoderFor, type Codec } from '../codecs'
import { VOICE_VERSION } from './clipId'

// Recordings that ship with the app (public/voice): lines that never change, such as the welcome,
// recorded once in Assisa's usual voice and played from their file. They are never asked of the voice
// service, so they cost nothing, on any device, however often they are heard, and they still play
// when the voice service is out of credit or not set up.
//
//   /voice/index.json   { "version": "assisa-voice-v6", "ids": ["…"] }   which lines are recorded
//   /voice/<id>.pcm     the line (24 kHz, mono, 16-bit)
//   /voice/<id>.adpcm   the same, a quarter of the size, for the slowest connections
//
// They are made with `npm run voice:record` (scripts/record-voice.mjs). A line that isn't recorded,
// or is said in a voice the customer chose, is asked of the voice service as before.

type Index = { version?: unknown; ids?: unknown }

let index: Promise<Set<string>> | undefined

/** The ids of the lines recorded for this version of the voice (none if the list can't be read). */
export function shippedIds(): Promise<Set<string>> {
  index ??= fetch('/voice/index.json')
    .then((res) => (res.ok ? (res.json() as Promise<Index>) : null))
    .then((list) => new Set(list && list.version === VOICE_VERSION && Array.isArray(list.ids) ? list.ids.filter((id): id is string => typeof id === 'string') : []))
    .catch(() => new Set<string>())
  return index
}

/** Is this line recorded? */
export const isShipped = async (id: string) => (await shippedIds()).has(id)

/** A recorded line's sound; nothing if it isn't recorded or its file can't be had (it is then asked
 *  of the voice service). `codec`: the form the connection can carry now. */
export async function shippedClip(id: string, codec: Codec): Promise<Float32Array | null> {
  if (!(await isShipped(id))) return null
  // A whole file is small: only the slowest connection needs the smaller one.
  const form: Codec = codec === 'adpcm' ? 'adpcm' : 'pcm'
  try {
    const res = await fetch(`/voice/${id}.${form}`)
    // A missing file comes back as the app's own page, not as sound.
    if (!res.ok || (res.headers.get('Content-Type') ?? '').includes('text/html')) return null
    const samples = decoderFor(form).push(new Uint8Array(await res.arrayBuffer()))
    return samples.length ? samples : null
  } catch {
    return null
  }
}

/** For tests: forget the list, so it is read again. */
export const forgetShipped = () => {
  index = undefined
}
