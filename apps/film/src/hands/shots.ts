// The pictures the people-led films are told with. Each is a photograph (and, for some, a
// five-second moving version of it) made on Design Arena; the files live in public/pictures, out of
// git. A film picks pictures from here and says when each plays (hands.ts, glass.ts).
import type { Picture, Shape, Shot, View } from './story'

const v = (fx: number, fy: number, s = 1): View => ({ fx, fy, s })

/** Each picture, and its usual slow camera move (a push or a drift of a few per cent, never more). */
export const PICS = {
  hall: { still: 'p1-hall.png', w: 2016, h: 1152, clip: { file: 'v1-hall.mp4', w: 1344, h: 768, len: 5.1 }, wide: [v(0.5, 0.5), v(0.5, 0.5, 1.03)], tall: [v(0.42, 0.45), v(0.42, 0.45, 1.05)] },
  /** The same hall as a still, pulling back: for "10:40", and behind the close. */
  hallStill: { still: 'p1-hall.png', w: 2016, h: 1152, wide: [v(0.42, 0.4, 1.14), v(0.46, 0.46, 1.0)], tall: [v(0.4, 0.42, 1.12), v(0.42, 0.45, 1.0)] },
  kehinde: { still: 'p2-kehinde-queue.png', w: 1792, h: 1024, clip: { file: 'v2-kehinde-queue.mp4', w: 1280, h: 720, len: 5.8, from: 0.8 }, wide: [v(0.5, 0.5), v(0.5, 0.5, 1.02)], tall: [v(0.5, 0.5), v(0.5, 0.5, 1.03)] },
  // Only the start of this clip is used: by its end both men are smiling, which is the wrong mood.
  bello: { still: 'p3-bello-form.png', w: 1365, h: 768, clip: { file: 'v3-bello-form.mp4', w: 1280, h: 720, len: 2.7 }, wide: [v(0.5, 0.5), v(0.5, 0.5, 1.02)], tall: [v(0.47, 0.5), v(0.47, 0.5, 1.03)] },
  belloStill: { still: 'p3-bello-form.png', w: 1365, h: 768, wide: [v(0.45, 0.5, 1.06), v(0.45, 0.5, 1.1)], tall: [v(0.45, 0.5, 1.04), v(0.45, 0.5, 1.08)] },
  // The clip pushes in by itself, so the camera here barely moves.
  ngozi: { still: 'p4-ngozi-watch.png', w: 1792, h: 1024, clip: { file: 'v4-ngozi-watch.mp4', w: 1920, h: 1088, len: 5.1 }, wide: [v(0.5, 0.5), v(0.5, 0.5, 1.02)], tall: [v(0.52, 0.5), v(0.52, 0.5, 1.03)] },
  amaka: { still: 'p5-amaka-counter.png', w: 1365, h: 768, clip: { file: 'v5-amaka-counter.mp4', w: 1920, h: 1080, len: 4.9 }, wide: [v(0.5, 0.5), v(0.52, 0.5, 1.02)], tall: [v(0.5, 0.5), v(0.52, 0.5, 1.03)] },
  walk: { still: 'have-kehinde-walks-up.png', w: 1792, h: 1024, wide: [v(0.55, 0.5), v(0.6, 0.48, 1.07)], tall: [v(0.64, 0.5), v(0.66, 0.5, 1.05)] },
  // The camera is locked in this clip, so Assisa's own screen can sit on the tablet.
  speak: { still: 'p7-kehinde-speaks.png', w: 1792, h: 1024, clip: { file: 'v7-kehinde-speaks.mp4', w: 1904, h: 1088, len: 4.9 }, wide: [v(0.5, 0.5), v(0.5, 0.5)], tall: [v(0.6, 0.5), v(0.6, 0.5)] },
  /** The same picture, pushed in: soft, as the background of the form scene. */
  speakStill: { still: 'p7-kehinde-speaks.png', w: 1792, h: 1024, wide: [v(0.5, 0.5, 1.05), v(0.5, 0.5, 1.1)], tall: [v(0.6, 0.5, 1.05), v(0.6, 0.5, 1.1)] },
  ngoziSpeaks: { still: 'have-ngozi-speaks.png', w: 1668, h: 943, wide: [v(0.5, 0.5), v(0.5, 0.5)], tall: [v(0.6, 0.5), v(0.6, 0.5)] },
  // The camera is locked in this clip: the drift to the left is ours, to leave room for what reaches her.
  desk: { still: 'p8-amaka-desk.png', w: 1365, h: 768, clip: { file: 'v8-amaka-desk.mp4', w: 1920, h: 1088, len: 5.1 }, wide: [v(0.4, 0.5), v(0.36, 0.5, 1.05)], tall: [v(0.3, 0.5), v(0.3, 0.5, 1.05)] },
  /** The same picture as a still: soft, behind a close. */
  deskStill: { still: 'p8-amaka-desk.png', w: 1365, h: 768, wide: [v(0.4, 0.5), v(0.36, 0.5, 1.05)], tall: [v(0.3, 0.5), v(0.3, 0.5, 1.05)] },
  shop: { still: 'p9-kehinde-shop.jpg', w: 1392, h: 752, clip: { file: 'v9-kehinde-shop.mp4', w: 2016, h: 1088, len: 5.1 }, wide: [v(0.55, 0.5), v(0.56, 0.5, 1.02)], tall: [v(0.58, 0.5), v(0.58, 0.5, 1.03)] },
  /** A customer at home in the evening, on her phone. She is on the left; the right is soft. */
  home: { still: 'e-home-phone.png', w: 2720, h: 1536, wide: [v(0.5, 0.5), v(0.46, 0.5, 1.05)], tall: [v(0.2, 0.5), v(0.2, 0.5, 1.05)] },
  /** The officer before the bank opens: the hall empty, the morning light. She is on the right. */
  before: { still: 'a-amaka-before-opening.jpg', w: 1792, h: 1024, wide: [v(0.5, 0.5), v(0.56, 0.5, 1.06)], tall: [v(0.7, 0.5), v(0.72, 0.5, 1.05)] },
  /** She looks up to greet the next person. */
  looksUp: { still: 'd-amaka-looks-up.png', w: 2560, h: 1440, wide: [v(0.5, 0.46), v(0.5, 0.45, 1.05)], tall: [v(0.5, 0.5), v(0.5, 0.5, 1.05)] },
  /** The hall from behind the officer's shoulder. */
  view: { still: 'b-amaka-view.png', w: 1536, h: 1024, wide: [v(0.5, 0.48), v(0.54, 0.46, 1.06)], tall: [v(0.62, 0.46), v(0.64, 0.46, 1.05)] },
  viewStill: { still: 'b-amaka-view.png', w: 1536, h: 1024, wide: [v(0.54, 0.46, 1.12), v(0.5, 0.48, 1.0)], tall: [v(0.64, 0.46, 1.1), v(0.62, 0.46, 1.0)] },
  /** The stack of filled-in forms on her desk. */
  forms: { still: 'c-forms.png', w: 1376, h: 768, wide: [v(0.5, 0.5), v(0.46, 0.5, 1.07)], tall: [v(0.36, 0.52), v(0.34, 0.52, 1.06)] },
} satisfies Record<string, Picture>

export type PicId = keyof typeof PICS

/** A picture placed in a film. */
export const shot = (id: string, pic: PicId, at: number, grade: Shot['grade'], soft = false): Shot => ({ ...(PICS[pic] as Picture), id, at, grade, soft })

/** Where the picture is shown: the whole frame in the wide film; a band across the middle in the tall one. */
export const STAGE: Record<Shape, { W: number; H: number; win: { x: number; y: number; w: number; h: number } }> = {
  wide: { W: 1920, H: 1080, win: { x: 0, y: 0, w: 1920, h: 1080 } },
  tall: { W: 1080, H: 1920, win: { x: 0, y: 330, w: 1080, h: 900 } },
}

/**
 * The four corners of the tablet's glass in the two pictures that show it (top-left, top-right,
 * bottom-right, bottom-left), in the pixels of what plays: the clip for `speak`, the still for
 * `ngoziSpeaks`. Also where each speaker's microphone is, and where on the tablet her voice arrives.
 */
export const TABLET = {
  speak: { quad: [[1187, 223], [1757, 225], [1702, 792], [1136, 680]], mic: [742, 456] as [number, number], ear: [1150, 452] as [number, number] },
  ngoziSpeaks: { quad: [[1021, 183], [1489, 191], [1437, 670], [976, 573]], mic: [636, 374] as [number, number], ear: [990, 432] as [number, number] },
}
