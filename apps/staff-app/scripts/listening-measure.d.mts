// What scripts/listening-measure.mjs exports (read by tests).
export declare function words(text: unknown): string[]
export declare function wordErrorRate(expected: string, heard: string): number
export declare function readEntry(name: string, entry: unknown): { text: string; language: 'en' | 'pcm' }
export declare function parseWav(bytes: Uint8Array): { samples: Float32Array; rate: number }
export declare function toRate(samples: Float32Array, from: number, to?: number): Float32Array
export declare function averages(rows: { language: string; wer: number; seconds: number }[]): Record<string, { files: number; wer: number; seconds: number }>
