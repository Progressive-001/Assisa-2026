// "Read it to me": her recorded pieces, held in memory on the tablet, and joined into one sound.
//
// The pieces are generic (a digit, a month, a letter; nothing of anyone's), so they are fetched
// ahead, once a visit's language is known, from this app's own files (public/voice), like her other
// recordings: never while a customer's details are being read. Fetching them one by one at that
// moment would tell the network, piece by piece, what the details are. A reading itself makes no
// request of any kind: it joins sounds already in memory and plays them through the tablet's own
// audio output (the headset, when one is in).
//
// If a piece the reading needs isn't on the tablet (not recorded yet, not loaded, said in another
// voice), nothing is read: not by the outside voice, not by the tablet's own voice. She says her
// fixed line asking a member of staff to read the details out instead (staffLine).

import { decoderFor } from '../codecs'
import { createStore } from '../modelStatus'
import { shippedIds } from '../tts/shipped'
import { clipId } from '../tts/clipId'
import { styleFor } from '../instructions'
import { speakable } from '../speakable'
import { linesFor } from '../../language/lines'
import { PIECE_KEYS, PIECE_PROVIDER, pieceClipId, type PieceKey, type PieceLanguage } from './pieces'
import type { Step } from './join'

/** The recordings' rate: 24 kHz, mono. */
export const PIECE_RATE = 24000

type Held = { sounds: Map<PieceKey, Float32Array>; staff?: Float32Array }
/** Each language's pieces, in one voice, once loaded: `${language}|${voice}`. */
const held = new Map<string, Held>()
const loading = new Map<string, Promise<Held>>()

/** Which sets are whole (every piece on the tablet), for the screen to follow. */
export const piecesReady = createStore<Record<string, boolean>>({})

const keyOf = (language: PieceLanguage, voice: string) => `${language}|${voice}`

/** Her line asking a member of staff to read the details out, as her recordings name it. */
export function staffLineId(language: PieceLanguage, voice: string): string {
  const said = speakable(linesFor(language).staffReadsDetails)
  return clipId(PIECE_PROVIDER, voice, styleFor(said), '', language === 'pcm' ? 'pcm' : '', said)
}

/** One recording, from the app's own files. */
export async function fetchSound(id: string): Promise<Float32Array | undefined> {
  try {
    const res = await fetch(`/voice/${id}.pcm`)
    if (!res.ok || (res.headers.get('Content-Type') ?? '').includes('text/html')) return undefined
    const samples = decoderFor('pcm').push(new Uint8Array(await res.arrayBuffer()))
    return samples.length ? samples : undefined
  } catch {
    return undefined
  }
}

/**
 * Fetch a language's pieces, in one voice, into memory (ahead of any reading). Only the recorded ones
 * are asked for (public/voice/index.json); a few at a time. Resolves when done; again at once after.
 */
export function loadPieces(language: PieceLanguage, voice: string): Promise<Held> {
  const key = keyOf(language, voice)
  const had = loading.get(key)
  if (had) return had
  const task = (async () => {
    const recorded = await shippedIds()
    const sounds = new Map<PieceKey, Float32Array>()
    const wanted = PIECE_KEYS.filter((k) => recorded.has(pieceClipId(k, language, voice)))
    for (let i = 0; i < wanted.length; i += 6) {
      const batch = wanted.slice(i, i + 6)
      const got = await Promise.all(batch.map((k) => fetchSound(pieceClipId(k, language, voice))))
      batch.forEach((k, n) => got[n] && sounds.set(k, got[n]!))
    }
    const staffId = staffLineId(language, voice)
    const staff = recorded.has(staffId) ? await fetchSound(staffId) : undefined
    const set: Held = { sounds: new Map([...sounds].map(([k, s]) => [k, trimmed(s)])), staff }
    held.set(key, set)
    piecesReady.set({ ...piecesReady.get(), [key]: PIECE_KEYS.every((k) => set.sounds.has(k)) })
    return set
  })()
  loading.set(key, task)
  return task
}

/** Every piece of the language is on the tablet, in this voice: "Read it to me" can be offered. */
export const readAloudReady = (language: PieceLanguage, voice: string) => !!piecesReady.get()[keyOf(language, voice)]

/** Her staff-read line, if it is on the tablet (it is said in place of a reading that can't be made). */
export const heldStaffLine = (language: PieceLanguage, voice: string) => held.get(keyOf(language, voice))?.staff

// ── Joining ──────────────────────────────────────────────────────────

/** Quieter than this is silence at a clip's ends (the recording's own breath before and after). */
const QUIET = 0.012
/** Kept either side of the voice, and the fade in and out, so no join clicks. */
const MARGIN = Math.round(PIECE_RATE * 0.012)
const FADE = Math.round(PIECE_RATE * 0.006)

/** A clip with the silence at its ends taken off, and a short fade either side. */
export function trimmed(clip: Float32Array): Float32Array {
  let start = 0
  let end = clip.length
  while (start < end && Math.abs(clip[start]) < QUIET) start++
  while (end > start && Math.abs(clip[end - 1]) < QUIET) end--
  if (start >= end) return new Float32Array(0)
  const out = clip.slice(Math.max(0, start - MARGIN), Math.min(clip.length, end + MARGIN))
  const fade = Math.min(FADE, Math.floor(out.length / 2))
  for (let i = 0; i < fade; i++) {
    const g = i / fade
    out[i] *= g
    out[out.length - 1 - i] *= g
  }
  return out
}

/** `sound`: the whole reading; none when a piece is missing (`missing`) or there is nothing to read. */
export type Joined = { sound?: Float32Array; missing: PieceKey[] }

/** The reading as one sound: each piece in turn, with its silence before it. Nothing, and what is
 *  missing, if any piece it needs isn't on the tablet. */
export function joinSound(steps: readonly Step[], sounds: ReadonlyMap<PieceKey, Float32Array>): Joined {
  const missing = [...new Set(steps.map((s) => s.piece).filter((p) => !sounds.get(p)?.length))]
  if (missing.length || !steps.length) return { missing }
  const gaps = steps.map((s) => Math.round(Math.max(0, s.gap) * PIECE_RATE))
  const length = steps.reduce((n, s, i) => n + gaps[i] + sounds.get(s.piece)!.length, 0)
  const sound = new Float32Array(length)
  let at = 0
  steps.forEach((s, i) => {
    at += gaps[i]
    const clip = sounds.get(s.piece)!
    sound.set(clip, at)
    at += clip.length
  })
  return { sound, missing: [] }
}

/** The pieces held for a language and voice (empty when none are loaded). */
export const heldPieces = (language: PieceLanguage, voice: string): ReadonlyMap<PieceKey, Float32Array> => held.get(keyOf(language, voice))?.sounds ?? new Map()

/** For tests: forget everything loaded. */
export function forgetPieces() {
  held.clear()
  loading.clear()
  piecesReady.set({})
}
