// The people-led films there are, by name.
import { BRANCH } from './branch'
import { GLASS } from './glass'
import { HANDS } from './hands'
import { FPS, type Story } from './story'
import { TEASER } from './teaser'

export const STORIES = { hands: HANDS, glass: GLASS, branch: BRANCH, teaser: TEASER } satisfies Record<string, Story>
export type StoryId = keyof typeof STORIES
/** How long a film runs, in frames. */
export const framesOf = (film: StoryId) => Math.ceil(STORIES[film].end * FPS)
