import {
  type CardStanding,
  REQUESTS_COPY,
  type Rating,
  type TitleRelease,
  inSourceOrder,
  releaseOf,
} from '@raven/core'
import { ratingSaidOf } from '@raven/ui/headless'

// The day a title comes out, or that its details are still read, so nothing says it is unannounced yet.
export type ReleaseFact = { release: TitleRelease | null; isReading: boolean }

// What a poster on Requests says under its title's name, top to bottom.
export type UpcomingFacts = {
  released: ReleaseFact
  // Every score it has, drawn as one strip; none while it is still to come.
  ratings: readonly Rating[]
  // Its kind, and the day it was asked for, a line each.
  notes: readonly string[]
  standing: CardStanding | null
}

type ReleaseFactOfProps = {
  // `YYYY-MM-DD`, null while TMDB has no day, or undefined while the title's details are read.
  released: string | null | undefined
  today: string
}

export const releaseFactOf = ({ released, today }: ReleaseFactOfProps): ReleaseFact => ({
  release: releaseOf({ released: released ?? null, today }),
  isReading: released === undefined,
})

// "Released Nov 24, 2026", or that it has no day yet; null while that is read.
const releaseSaidOf = ({ release, isReading }: ReleaseFact): string | null => {
  if (release !== null) return `${REQUESTS_COPY.release[release.state]} ${release.day}`
  return isReading ? null : REQUESTS_COPY.release.unannounced
}

// What a screen reader says of a poster on Requests after its name, in the order it is drawn.
export const upcomingSaidOf = ({ released, ratings, notes, standing }: UpcomingFacts): string[] =>
  [
    releaseSaidOf(released),
    ...inSourceOrder(ratings).map(ratingSaidOf),
    ...notes,
    standing?.label ?? null,
  ].filter((part) => part !== null)
