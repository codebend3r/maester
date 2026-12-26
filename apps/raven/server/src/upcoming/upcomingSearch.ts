import { Inject, Injectable } from '@nestjs/common'
import {
  ITEM_TYPES,
  UPCOMING_SEARCH_SIZE,
  type UpcomingSearch as UpcomingSearchResult,
  type UpcomingTitle,
  requestKeyOf,
  uniqueUpcomingTitles,
} from '@raven/core'
import { TmdbClient } from '@/metadata/tmdbClient'
import { tmdbRatingsOf } from '@/metadata/tmdbShapes'
import { LibraryTitles } from '@/upcoming/libraryTitles'
import { UpcomingScores } from '@/upcoming/upcomingScores'

// The kinds a search looks among, as Requests' shelves do.
const SEARCHED_TYPES = [ITEM_TYPES.movie, ITEM_TYPES.show] as const

type Ranked = UpcomingTitle & { popularity: number }

/**
 * Searches all of TMDB for Requests: movies and shows with a poster that no
 * library holds, out already or still to come, the most popular first, each
 * that is out with its ratings.
 */
@Injectable()
export class UpcomingSearch {
  constructor(
    @Inject(TmdbClient) private readonly tmdb: Pick<TmdbClient, 'searchDated'>,
    @Inject(LibraryTitles) private readonly library: Pick<LibraryTitles, 'heldOf'>,
    @Inject(UpcomingScores) private readonly scores: Pick<UpcomingScores, 'scored'>,
  ) {}

  // What `query` finds; a blank one finds nothing without asking TMDB. Rejects with TMDB's error.
  async search(query: string): Promise<UpcomingSearchResult> {
    if (query.trim() === '') return { titles: [] }
    const found = await Promise.all(
      SEARCHED_TYPES.map(async (type) =>
        (await this.tmdb.searchDated({ type, query })).flatMap(
          ({ tmdbId, title, released, poster, popularity, rating }): Ranked[] =>
            poster == null
              ? []
              : [
                  {
                    type,
                    tmdbId,
                    title,
                    released,
                    poster,
                    popularity,
                    ratings: tmdbRatingsOf(rating),
                  },
                ],
        ),
      ),
    )
    const titles = uniqueUpcomingTitles(
      found.flat().toSorted((a, b) => b.popularity - a.popularity),
    )
    const held = this.library.heldOf(titles)
    const shown = titles
      .filter((title) => !held.has(requestKeyOf(title)))
      .slice(0, UPCOMING_SEARCH_SIZE)
      .map(({ popularity: _popularity, ...title }) => title)
    return { titles: await this.scores.scored(shown) }
  }
}
