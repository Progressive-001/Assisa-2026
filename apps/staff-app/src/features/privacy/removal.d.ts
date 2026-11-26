// What removal.js hands on: the browser's own removal functions (features/assistant/understand.ts).

/** Take out what must never reach the conversation or a model: BVN/NIN, card numbers, PINs, OTPs,
 *  card security codes and passwords, written as digits or said as words. `removed`: how many. */
export function redact(input: string): { text: string; removed: number; kinds: string[] }

/** Numbers said as words, as digits: "oh eight oh three" → "0803", "double six" → "66". */
export function digitWords(text: string): string
