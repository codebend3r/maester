import { NotFoundException } from '@nestjs/common'

// How marking or unmarking a favourite, or giving a title a mark or taking it back, went: done, or nothing by that id.
export const FAVOURITE_OUTCOMES = { done: 'done', missing: 'missing' } as const

export type FavouriteOutcome = (typeof FAVOURITE_OUTCOMES)[keyof typeof FAVOURITE_OUTCOMES]

type FavouriteAnsweredProps = { outcome: FavouriteOutcome; missing: string }

// Throws for a favourite or a mark that could not be given: 404 for nothing by that id.
export const favouriteAnswered = ({ outcome, missing }: FavouriteAnsweredProps): void => {
  switch (outcome) {
    case FAVOURITE_OUTCOMES.done:
      return
    case FAVOURITE_OUTCOMES.missing:
      throw new NotFoundException(missing)
    default: {
      const unknown: never = outcome
      return unknown
    }
  }
}
