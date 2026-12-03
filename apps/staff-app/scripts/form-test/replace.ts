// Re-placing a saved reading: run the app's current normalise and placement code on what the reader
// said (the saved `raw`) with the freshly prepared page layouts, in memory. A change to the placement
// code is then scored without a new paid reading. Pure: no files, no services.

import { layoutFrom, type Layout } from '../../src/features/forms/layout.ts'
import { normalise, type Reading } from '../../src/features/forms/normalise.ts'
import { MAX_PAGE } from '../../server/formReader.ts'

/** A prepared page as prepare.mjs saved it: its picture's size and bytes, and its layout as saved. */
export type PreparedPage = { w?: number; h?: number; bytes?: number; layout?: unknown }

/** The pages the app would keep from these files, as the server does (formReader's keptPages): every
 *  file a page picture with its size and small enough, each with its layout checked by `layoutFrom`.
 *  Otherwise none, and the form is placed in Assisa's own layout (no places on a page). */
export function pagesFrom(files: PreparedPage[]): { w: number; h: number; layout?: Layout }[] {
  if (!files.length || files.some((f) => !f.w || !f.h || (f.bytes ?? 0) > MAX_PAGE)) return []
  return files.map((f) => ({ w: f.w!, h: f.h!, layout: layoutFrom(f.layout) }))
}

/** The form Assisa makes from a saved raw reading today, on the freshly prepared pages. */
export function replace(raw: unknown, id: string, files: PreparedPage[]): Reading {
  return normalise(raw, id, pagesFrom(files))
}
