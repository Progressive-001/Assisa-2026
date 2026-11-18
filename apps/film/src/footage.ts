// The real footage that has arrived (the shot list is in
// docs/private/plans/Explainer_Film_and_Hero_Plan.md). Put each clip in public/footage and list it
// here; until then the film shows a placeholder card for that shot.

export type ShotNo = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

/** Shot → its file in public/footage, and where in the clip to start (seconds). */
export const FOOTAGE: Partial<Record<ShotNo, { file: string; from?: number }>> = {
  // 1: { file: 'shot-1.mp4', from: 0.5 },
}
