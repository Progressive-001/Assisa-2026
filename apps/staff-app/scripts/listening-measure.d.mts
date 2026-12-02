// What scripts/listening-measure.mjs exports (read by tests).
export declare function normalise(text: unknown): string
export declare function words(text: unknown): string[]
export declare function wordErrors(expected: string, heard: string): { errors: number; words: number }
export declare function wordErrorRate(expected: string, heard: string): number
export declare function nameWords(expected: string): string[]
export declare function namesHeard(expected: string, heard: string): { names: number; heard: number; missed: string[] }
export declare function readEntry(name: string, entry: unknown): { text: string; language: 'en' | 'pcm' }
export declare function parseWav(bytes: Uint8Array): { samples: Float32Array; rate: number }
export declare function toRate(samples: Float32Array, from: number, to?: number): Float32Array
export declare function averages(
  rows: { language: string; wer: number; seconds: number; errors?: number; words?: number; names?: number; namesHeard?: number }[]
): Record<string, { files: number; wer: number; pooledWer: number; words: number; seconds: number; names: number; namesHeard: number }>
export declare function parseArgs(argv: string[]): { folder: string | undefined; device: string; model: string | undefined }
