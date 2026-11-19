// The real footage for the opening (the real branch: real hands, real paper). Each shot names its
// clip in public/footage, and where in the clip to start; a shot whose clip isn't there shows a
// placeholder card instead (Footage.tsx), so the film always renders.
//
// Today these are free stock clips (Mixkit Stock Video Free License: commercial use, no credit
// needed; each clip's page is listed in public/footage/LICENCES.txt), all of the same man at his
// desk. Emmanuel's own footage replaces them shot by shot: put the clip in public/footage and
// change the file name here (the shot list is in docs/private/plans/Explainer_Film_and_Hero_Plan.md).

export type ShotNo = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

/** A clip, and where in it to start (seconds). `at`: which part of the picture to keep when it is cropped. */
export type Clip = { file: string; from: number; at?: string }

/** For a landscape or square frame, and for a portrait one (a tall clip suits a tall frame). */
export const FOOTAGE: Partial<Record<ShotNo, { wide: Clip; tall?: Clip }>> = {
  // 1 · A pen hesitates over the sheet: "Which box?"
  1: { wide: { file: 'mixkit-39844-1080.mp4', from: 0.6 }, tall: { file: 'mixkit-39855-1080.mp4', from: 0.5 } },
  // 2 · Close on the hand and the biro: "Abeg, borrow me your biro."
  2: { wide: { file: 'mixkit-39855-1080.mp4', from: 2.6, at: '50% 42%' }, tall: { file: 'mixkit-39855-1080.mp4', from: 4.2 } },
  // 3 · Tired of it: "Please, help me fill this one."
  3: { wide: { file: 'mixkit-39854-1080.mp4', from: 3, at: '50% 28%' }, tall: { file: 'mixkit-39854-1080.mp4', from: 3 } },
  // 4 · The papers go up in the air.
  4: { wide: { file: 'mixkit-39847-1080.mp4', from: 2.7 }, tall: { file: 'mixkit-39858-1080.mp4', from: 2.4 } },
  // 5 · …and come down: "Every day. In every branch."
  5: { wide: { file: 'mixkit-39847-1080.mp4', from: 4.4 }, tall: { file: 'mixkit-39858-1080.mp4', from: 4.2 } },
  // 6 · A calm hand on the blank sheet: "What if they could just say it?"
  6: { wide: { file: 'mixkit-39849-1080.mp4', from: 0.2 }, tall: { file: 'mixkit-39857-1080.mp4', from: 0.2 } },
  // 7 · The sheet is lifted off the desk (and becomes the paper of Assisa's world).
  7: { wide: { file: 'mixkit-39848-1080.mp4', from: 4.7 }, tall: { file: 'mixkit-39856-1080.mp4', from: 1.4 } },
  // 8 · (Spare) A hand on a tablet.
  8: { wide: { file: 'mixkit-41204-1080.mp4', from: 1 } },
}
