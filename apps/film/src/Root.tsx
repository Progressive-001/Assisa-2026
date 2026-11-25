// Every film, in every shape it is made in. Open them all in Remotion Studio (npm run studio).
import { Composition } from 'remotion'
import Film, { type FilmProps } from './Film'
import Logo, { LOGO_FRAMES } from './Logo'
import PeopleFilm, { type PeopleFilmProps } from './PeopleFilm'
import { framesOf } from './hands/stories'
import { DURATION, FPS } from './film/clock'

const cuts: { id: string; width: number; height: number; props: FilmProps }[] = [
  // "Say it": one customer's Monday morning, told twice. Wide, and tall for a phone.
  { id: 'Film-16x9', width: 1920, height: 1080, props: { shape: 'wide', look: 'slate' } },
  { id: 'Film-9x16', width: 1080, height: 1920, props: { shape: 'tall', look: 'slate' } },
]
const people: { id: string; width: number; height: number; props: PeopleFilmProps }[] = [
  // "Not enough hands": the hall and its people, in photographs.
  { id: 'Hands-16x9', width: 1920, height: 1080, props: { film: 'hands', shape: 'wide' } },
  { id: 'Hands-9x16', width: 1080, height: 1920, props: { film: 'hands', shape: 'tall' } },
  // "Behind the glass": the same Monday, from the staff's side of the counter.
  { id: 'Glass-16x9', width: 1920, height: 1080, props: { film: 'glass', shape: 'wide' } },
  { id: 'Glass-9x16', width: 1080, height: 1920, props: { film: 'glass', shape: 'tall' } },
  // "In the branch too": the bank's app, its staff, and now Assisa. Nothing replaced.
  { id: 'Branch-16x9', width: 1920, height: 1080, props: { film: 'branch', shape: 'wide' } },
  { id: 'Branch-9x16', width: 1080, height: 1920, props: { film: 'branch', shape: 'tall' } },
  // The teaser ("One Monday" on the website): under twenty seconds, cut from the films above.
  { id: 'Teaser-9x16', width: 1080, height: 1920, props: { film: 'teaser', shape: 'tall' } },
  { id: 'Teaser-16x9', width: 1920, height: 1080, props: { film: 'teaser', shape: 'wide' } },
]

export function Root() {
  return (
    <>
      {cuts.map((c) => (
        <Composition key={c.id} id={c.id} component={Film} durationInFrames={DURATION} fps={FPS} width={c.width} height={c.height} defaultProps={c.props} />
      ))}
      {/* The logo animation: a voice becomes her mark. Wide, square and tall. */}
      {([['Logo-16x9', 1920, 1080], ['Logo-1x1', 1080, 1080], ['Logo-9x16', 1080, 1920]] as const).map(([id, w, h]) => (
        <Composition key={id} id={id} component={Logo} durationInFrames={LOGO_FRAMES} fps={FPS} width={w} height={h} />
      ))}
      {people.map((c) => (
        <Composition key={c.id} id={c.id} component={PeopleFilm} durationInFrames={framesOf(c.props.film)} fps={FPS} width={c.width} height={c.height} defaultProps={c.props} />
      ))}
    </>
  )
}
