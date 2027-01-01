import {
  ITEM_TYPES,
  type MatchItemType,
  RATING_KINDS,
  RATING_SOURCES,
  TMDB_GENRES,
  UPCOMING_KINDS,
  UPCOMING_SEARCH_SIZE,
  requestKeyOf,
} from '@raven/core'
import { describe, expect, it } from 'vitest'
import type { DiscoveredTitle } from '@/metadata/tmdbShapes'
import { UpcomingSearch } from '@/upcoming/upcomingSearch'

type TitleProps = {
  id: number
  released: string
  popularity: number
  poster?: string | null
  genreIds?: number[]
  originalLanguage?: string | null
}

const found = ({
  id,
  released,
  popularity,
  poster = `/p${id}.jpg`,
  genreIds = [],
  originalLanguage = null,
}: TitleProps): DiscoveredTitle => ({
  tmdbId: String(id),
  title: `Title ${id}`,
  released,
  poster,
  popularity,
  genreIds,
  originalLanguage,
  rating: { value: 7.5, votes: 40 },
})

// A viewer nothing is locked to.
const EVERYONE = { seenItems: (itemIds: readonly number[]) => new Set(itemIds) }

type SetUpProps = {
  answers: Record<MatchItemType, DiscoveredTitle[]>
  // The library's item for each title held, by its request key.
  held?: Record<string, number>
  // Each title's Metascore, by its request key.
  scores?: Record<string, number>
}

const setUp = ({ answers, held = {}, scores = {} }: SetUpProps) => {
  const asked: string[] = []
  const search = new UpcomingSearch(
    {
      searchDated: async ({ type, query }) => {
        asked.push(`${type}:${query}`)
        return answers[type]
      },
    },
    {
      itemsOf: ({ asks }) =>
        new Map(
          asks.map(requestKeyOf).flatMap((key): [string, number][] => {
            const itemId = held[key]
            return itemId === undefined ? [] : [[key, itemId]]
          }),
        ),
    },
    {
      scored: async (titles) =>
        titles.map((title) => ({
          ...title,
          metacritic: scores[requestKeyOf(title)] ?? null,
          ratings: [...title.ratings],
        })),
    },
  )
  return { search, asked }
}

describe('UpcomingSearch', () => {
  it('keeps movies and shows with a poster, out already or still to come, the most popular first', async () => {
    const { search, asked } = setUp({
      answers: {
        [ITEM_TYPES.movie]: [
          found({ id: 1, released: '2000-05-05', popularity: 90 }),
          found({ id: 2, released: '2026-11-15', popularity: 10 }),
          found({ id: 3, released: '2027-01-01', popularity: 50, poster: null }),
        ],
        [ITEM_TYPES.show]: [found({ id: 4, released: '2026-12-01', popularity: 40 })],
      },
      scores: { 'movie:1': 67 },
    })
    const { titles } = await search.search({ query: 'gladiator', viewer: EVERYONE })
    expect(titles.map(({ type, tmdbId }) => `${type}:${tmdbId}`)).toEqual([
      'movie:1',
      'show:4',
      'movie:2',
    ])
    expect(titles[1]).toEqual({
      type: ITEM_TYPES.show,
      tmdbId: '4',
      title: 'Title 4',
      released: '2026-12-01',
      poster: '/p4.jpg',
      kind: UPCOMING_KINDS.show,
      metacritic: null,
      libraryItemId: null,
      ratings: [
        { source: RATING_SOURCES.tmdb, kind: RATING_KINDS.audience, value: 7.5, votes: 40 },
      ],
    })
    expect(titles[0]?.metacritic).toBe(67)
    expect(asked.toSorted()).toEqual(['movie:gladiator', 'show:gladiator'])
  })

  it('says what each is, a documentary or anime among them', async () => {
    const { search } = setUp({
      answers: {
        [ITEM_TYPES.movie]: [
          found({
            id: 1,
            released: '2027-01-01',
            popularity: 90,
            genreIds: [TMDB_GENRES.documentary],
          }),
        ],
        [ITEM_TYPES.show]: [
          found({
            id: 9,
            released: '2027-01-01',
            popularity: 30,
            genreIds: [TMDB_GENRES.animation],
            originalLanguage: 'ja',
          }),
        ],
      },
    })
    const { titles } = await search.search({ query: 'dune', viewer: EVERYONE })
    expect(titles.map(({ kind }) => kind)).toEqual([
      UPCOMING_KINDS.documentary,
      UPCOMING_KINDS.animeShow,
    ])
  })

  it('keeps what a library holds already in its place, with its item there', async () => {
    const { search } = setUp({
      answers: {
        [ITEM_TYPES.movie]: [
          found({ id: 1, released: '2027-01-01', popularity: 90 }),
          found({ id: 2, released: '2027-01-01', popularity: 80 }),
        ],
        [ITEM_TYPES.show]: [],
      },
      held: { 'movie:1': 40 },
    })
    const { titles } = await search.search({ query: 'dune', viewer: EVERYONE })
    expect(titles.map((title) => [title.tmdbId, title.libraryItemId])).toEqual([
      ['1', 40],
      ['2', null],
    ])
  })

  it('never lets titles a library holds crowd out the ones it does not', async () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      found({ id: index + 1, released: '2027-01-01', popularity: 100 - index }),
    )
    const held = Object.fromEntries(
      many.slice(0, 25).map(({ tmdbId }) => [`movie:${tmdbId}`, Number(tmdbId)]),
    )
    const { search } = setUp({
      answers: { [ITEM_TYPES.movie]: many, [ITEM_TYPES.show]: [] },
      held,
    })
    const { titles } = await search.search({ query: 'a', viewer: EVERYONE })
    const missing = titles.filter(({ libraryItemId }) => libraryItemId === null)
    expect(titles).toHaveLength(UPCOMING_SEARCH_SIZE + 5)
    expect(missing.map(({ tmdbId }) => tmdbId)).toEqual(['26', '27', '28', '29', '30'])
  })

  it(`answers ${UPCOMING_SEARCH_SIZE} no library holds at most, and asks TMDB nothing for a blank query`, async () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      found({ id: index + 1, released: '2027-01-01', popularity: 100 - index }),
    )
    const { search } = setUp({
      answers: { [ITEM_TYPES.movie]: many, [ITEM_TYPES.show]: [] },
    })
    expect((await search.search({ query: 'a', viewer: EVERYONE })).titles).toHaveLength(
      UPCOMING_SEARCH_SIZE,
    )
    const blank = setUp({ answers: { [ITEM_TYPES.movie]: many, [ITEM_TYPES.show]: [] } })
    expect(await blank.search.search({ query: '   ', viewer: EVERYONE })).toEqual({ titles: [] })
    expect(blank.asked).toEqual([])
  })
})
