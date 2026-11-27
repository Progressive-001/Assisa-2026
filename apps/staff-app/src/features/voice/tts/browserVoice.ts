// Assisa's free stand-in voice: the browser's own speech. In Microsoft Edge on Windows that means
// Microsoft's natural Nigerian voices (Ezinne and Abeo); elsewhere, the best English voice the
// device has. It speaks when the cloud voice can't (not set up, no credit left, out of reach), so
// the customer is never left reading in silence. It costs nothing.

import { setOutsideLevel } from './player'

export const canBrowserSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'

/** The parts of a voice the choice depends on (SpeechSynthesisVoice has these). */
export type VoiceInfo = { name: string; lang: string; localService?: boolean }

/** How well a voice suits Assisa: Nigerian English first, natural voices over robotic ones, a woman's
 *  voice (Assisa is "she") over a man's. Below zero: not English, never used. */
export function voiceScore(v: VoiceInfo): number {
  const lang = v.lang.toLowerCase().replace('_', '-')
  if (!lang.startsWith('en')) return -1
  const name = v.name.toLowerCase()
  let score = lang === 'en-ng' ? 100 : lang === 'en-gb' ? 20 : 10
  if (/natural|neural|online/.test(name)) score += 40
  if (/ezinne|female|zira|sonia|libby|aria|jenny|hazel|susan/.test(name)) score += 3
  return score
}

/** The best voice in the list for Assisa, or undefined if none speaks English. `installedOnly`: only
 *  a voice installed on the device (`localService`), never one that sends the words over the network
 *  to be spoken (Edge's "Online (Natural)" voices, Chrome's Google voices). Bank Privacy Mode uses
 *  only these, for a customer's own details (speechPlan.ts). */
export function bestVoice<T extends VoiceInfo>(voices: readonly T[], installedOnly = false): T | undefined {
  let best: T | undefined
  for (const v of voices) {
    if (installedOnly && v.localService !== true) continue
    if (voiceScore(v) >= 0 && (!best || voiceScore(v) > voiceScore(best))) best = v
  }
  return best
}

/** A message in pieces of about a sentence or two: some browsers stop a long utterance part way. */
export function pieces(text: string, max = 220): string[] {
  const sentences = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?…])\s+/)
  const out: string[] = []
  for (const s of sentences) {
    if (!s) continue
    const last = out.at(-1)
    if (last && last.length + s.length + 1 <= max) out[out.length - 1] = `${last} ${s}`
    else out.push(s)
  }
  return out
}

/** The device's voices; some browsers list them only a moment after the page opens. */
function voices(): Promise<SpeechSynthesisVoice[]> {
  const now = speechSynthesis.getVoices()
  if (now.length) return Promise.resolve(now)
  return new Promise((resolve) => {
    const done = () => {
      speechSynthesis.removeEventListener('voiceschanged', done)
      window.clearTimeout(wait)
      resolve(speechSynthesis.getVoices())
    }
    const wait = window.setTimeout(done, 1500)
    speechSynthesis.addEventListener('voiceschanged', done)
  })
}

// Safari on an iPhone or iPad says nothing from the free voice until the page's first words are
// spoken during a tap; after that it speaks whenever it is asked. Her lines are said later (after
// the answer is understood), so the first tap or key says a silent word to open it.
if (canBrowserSpeak) {
  const open = () => {
    for (const event of ['touchend', 'click', 'keydown']) window.removeEventListener(event, open, true)
    if (speechSynthesis.speaking || speechSynthesis.pending) return
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    speechSynthesis.speak(u)
  }
  for (const event of ['touchend', 'click', 'keydown']) window.addEventListener(event, open, true)
}

let chosen: SpeechSynthesisVoice | undefined
let installed: SpeechSynthesisVoice | null | undefined
/** The voice the free voice speaks with (chosen once). `installedOnly`: one installed on this device
 *  (undefined if it has none that speaks English). */
export async function freeVoice(installedOnly = false): Promise<SpeechSynthesisVoice | undefined> {
  if (installedOnly) {
    if (installed === undefined) installed = bestVoice(await voices(), true) ?? null
    return installed ?? undefined
  }
  chosen ??= bestVoice(await voices())
  return chosen
}

/** Does this device have an installed voice that speaks English? */
export const hasInstalledVoice = async () => canBrowserSpeak && !!(await freeVoice(true))

// How loud she is, for the turn line: the browser doesn't give the sound itself, so each word lifts
// it and it settles between words, like speech.
let talking = false
let lastWord = 0
setOutsideLevel(() => (talking ? 0.3 + 0.55 * Math.max(0, 1 - (performance.now() - lastWord) / 260) : 0))

let speakingNow = false
/** Who the free voice is speaking for (player.ts: one speaker, several parts of the app). */
let speakingFor = 0
/** The free voice is talking right now. */
export const freeVoiceSpeaking = () => speakingNow
/** The free voice is talking for someone else (not `owner`). */
export const freeVoiceBusy = (owner: number) => speakingNow && speakingFor !== owner

/** Say one piece; resolves true when it was said (or stopped), false when the browser couldn't say it. */
function sayPiece(text: string, voice: SpeechSynthesisVoice | undefined, onStart: () => void): Promise<boolean> {
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text)
    // A voice is always named when one was chosen: left to itself, a browser may pick a network voice.
    if (voice) u.voice = voice
    u.lang = voice?.lang ?? 'en-NG'
    u.rate = 0.95
    let started = false
    let settled = false
    const end = (ok: boolean) => {
      if (settled) return
      settled = true
      window.clearTimeout(cap)
      talking = false
      resolve(ok)
    }
    // A browser with a broken voice can start and never end: never wait on it for long.
    const cap = window.setTimeout(() => {
      speechSynthesis.cancel()
      end(started)
    }, 5000 + text.length * 90)
    u.onstart = () => {
      started = true
      talking = true
      lastWord = performance.now()
      onStart()
    }
    u.onboundary = () => {
      lastWord = performance.now()
    }
    u.onend = () => end(true)
    u.onerror = (e) => end(started || e.error === 'interrupted' || e.error === 'canceled')
    speechSynthesis.speak(u)
  })
}

/** Say a message with the free voice. `onStart` runs when the first word is heard. `installedOnly`:
 *  only with a voice installed on this device; with none, nothing is said ('failed'). */
export async function speakFree(text: string, isCurrent: () => boolean, onStart: () => void, owner = 0, installedOnly = false): Promise<'done' | 'stopped' | 'failed'> {
  if (!canBrowserSpeak) return 'failed'
  const voice = await freeVoice(installedOnly)
  if (!isCurrent()) return 'stopped'
  if (installedOnly && !voice) return 'failed'
  speechSynthesis.cancel()
  speakingNow = true
  speakingFor = owner
  let started = false
  try {
    for (const piece of pieces(text)) {
      const said = await sayPiece(piece, voice, () => {
        if (!started && isCurrent()) {
          started = true
          onStart()
        }
      })
      if (!isCurrent()) return 'stopped'
      if (!said && !started) return 'failed'
    }
    return started ? 'done' : 'failed'
  } finally {
    speakingNow = false
  }
}

/** Stop the free voice at once. With an `owner`: only if it is speaking for them. */
export function stopFreeVoice(owner?: number) {
  if (!canBrowserSpeak) return
  if (owner !== undefined && speakingNow && speakingFor !== owner) return
  speechSynthesis.cancel()
  talking = false
}

/** Hold the free voice where it is, and carry on from there. */
export function pauseFreeVoice() {
  if (canBrowserSpeak && speakingNow) speechSynthesis.pause()
}
export function resumeFreeVoice() {
  if (canBrowserSpeak) speechSynthesis.resume()
}
