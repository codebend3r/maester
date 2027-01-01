import { Inject, Injectable } from '@nestjs/common'
import {
  ITEM_TYPES,
  UPCOMING_SEARCH_SIZE,
  type UpcomingSearch as UpcomingSearchResult,
  type UpcomingTitle,
  requestKeyOf,
  uniqueUpcomingTitles,
} from '@raven/core'
import type { Viewer } from '@/lock/lockService'
import { TmdbClient } from '@/metadata/tmdbClient'
import { tmdbRatingsOf } from '@/metadata/tmdbShapes'
import { LibraryTitles } from '@/upcoming/libraryTitles'
import { upcomingKindOf } from '@/upcoming/upcomingKind'
import { UpcomingScores } from '@/upcoming/upcomingScores'

// The kinds a search looks among, as Requests' shelves do.
const SEARCHED_TYPES = [ITEM_TYPES.movie, ITEM_TYPES.show] as const

type SearchProps = { query: string; viewer: Pick<Viewer, 'seenItems'> }

type Ranked = UpcomingTitle & { popularity: number }

type Placed = { libraryItemId: number | null }

/**
 * The most popular of `titles`, in their order: `UPCOMING_SEARCH_SIZE` of
 * those a library holds and as many of the rest, so titles held already never
 * crowd out the ones that can be requested.
 */
const mostPopular = <Title extends Placed>(titles: readonly Title[]): Title[] => {
  const isHeld = ({ libraryItemId }: Placed): boolean => libraryItemId !== null
  const kept = new Set([
    ...titles.filter(isHeld).slice(0, UPCOMING_SEARCH_SIZE),
    ...titles.filter((title) => !isHeld(title)).slice(0, UPCOMING_SEARCH_SIZE),
  ])
  return titles.filter((title) => kept.has(title))
}

/**
 * Searches all of TMDB for Requests: movies and shows with a poster, in a
 * library or not, out already or still to come, the most popular first, each
 * that is out with its ratings, and one a library holds with its item there.
 */
@Injectable()
export class UpcomingSearch {
  constructor(
    @Inject(TmdbClient) private readonly tmdb: Pick<TmdbClient, 'searchDated'>,
    @Inject(LibraryTitles) private readonly library: Pick<LibraryTitles, 'itemsOf'>,
    @Inject(UpcomingScores) private readonly scores: Pick<UpcomingScores, 'scored'>,
  ) {}

  // What `query` finds; a blank one finds nothing without asking TMDB. Rejects with TMDB's error.
  async search({ query, viewer }: SearchProps): Promise<UpcomingSearchResult> {
    if (query.trim() === '') return { titles: [] }
    const found = await Promise.all(
      SEARCHED_TYPES.map(async (type) =>
        (await this.tmdb.searchDated({ type, query })).flatMap(
          ({
            tmdbId,
            title,
            released,
            poster,
            popularity,
            rating,
            genreIds,
            originalLanguage,
          }): Ranked[] =>
            poster == null
              ? []
              : [
                  {
                    type,
                    tmdbId,
                    title,
                    released,
                    poster,
                    kind: upcomingKindOf({ type, genreIds, originalLanguage }),
                    popularity,
                    ratings: tmdbRatingsOf(rating),
                  },
                ],
        ),
      ),
    )
    const titles = uniqueUpcomingTitles(
      found.flat().toSorted((a, b) => b.popularity - a.popularity),
    ).map(({ popularity: _popularity, ...title }) => title)
    const items = this.library.itemsOf({ asks: titles, viewer })
    const shown = titles.map((title) => ({
      ...title,
      libraryItemId: items.get(requestKeyOf(title)) ?? null,
    }))
    return { titles: await this.scores.scored(mostPopular(shown)) }
  }
}
