// What OpenAI charges for each model the demo uses, so the dashboard can estimate what one demo
// conversation costs (costs.ts). Rates are US dollars.
//
// Checked 7 November 2026 on OpenAI's published price list:
//   https://developers.openai.com/api/docs/pricing
// and the model pages (https://developers.openai.com/api/docs/models/<model>).
//
// To update: change the numbers and the CHECKED date below. Only the price table changes; the
// dashboard picks it up on the next restart. A model that isn't here is counted as "not priced"
// on the dashboard (never as free), so a new model shows up as a gap to fill in, not a wrong sum.

export const PRICES_CHECKED = '2026-11-07'
export const PRICES_SOURCE = 'https://developers.openai.com/api/docs/pricing'

/** A model's rates. Token rates are per 1 million tokens; `perMinute` is per minute of audio. */
export type Price = {
  /** Text sent to the model (instructions, the line to say, the conversation so far). */
  textIn?: number
  /** Text input OpenAI had cached from an earlier request: much cheaper. */
  textCachedIn?: number
  textOut?: number
  audioIn?: number
  audioCachedIn?: number
  /** Speech the model makes. */
  audioOut?: number
  /** Billed by the length of the audio (listening), not by tokens. */
  perMinute?: number
  /** Not a published rate but OpenAI's own estimate, or a figure still to confirm. */
  note?: string
}

export const PRICES: Record<string, Price> = {
  // Listening: billed by the minute of audio heard (the price list shows no token rates for it).
  'gpt-transcribe': { perMinute: 0.0045 },
  // Understanding (the Responses API). Standard tier, not batch.
  'gpt-5.4-mini': { textIn: 0.75, textCachedIn: 0.075, textOut: 4.5 },
  // Speaking: the realtime voice. Text and audio tokens have their own rates.
  'gpt-realtime-2.1-mini': { textIn: 0.6, textCachedIn: 0.06, textOut: 2.4, audioIn: 10, audioCachedIn: 0.3, audioOut: 20 },
  // The old speech model, the fallback until 6 January 2027. Its plain speech endpoint reports no
  // usage, so it is estimated from the length of the audio: OpenAI's own figure of about
  // $0.015 a minute ($12 per 1M audio tokens out), plus the text in.
  'gpt-4o-mini-tts': { textIn: 0.6, perMinute: 0.015, note: 'estimated from audio length: OpenAI’s ~$0.015/minute figure, to confirm' },
}

/** The rates for `model`, if it is in the table. */
export const priceOf = (model: string): Price | undefined => (Object.hasOwn(PRICES, model) ? PRICES[model] : undefined)
