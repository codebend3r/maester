import { describe, expect, it } from 'bun:test'
import { LISTING_FILTERS, MEDIA_SORTS, RATING_SOURCES, WATCHED_FILTERS } from '@/contract'
import {
  type ListingFacts,
  filterToggled,
  filtersFrom,
  filtersParams,
  narrowedBy,
  pickedCount,
  scoreFloorLabel,
  unmetFilters,
} from '@/listingFilters'
import { listingPageQuery, mediaListQuery } from '@/mediaListQuery'

const FACTS: ListingFacts = {
  watched: [WATCHED_FILTERS.unwatched],
  genre: ['Drama', 'Mystery'],
  decade: ['2020'],
  resolution: ['4K', '1080p'],
  score: ['8', '7'],
  studio: ['hbo'],
}

describe('unmetFilters', () => {
  it('lists a title with any value of a filter, for every filter picked', () => {
    expect(unmetFilters({ facts: FACTS, filters: {} })).toEqual([])
    expect(unmetFilters({ facts: FACTS, filters: { genre: ['Comedy', 'Drama'] } })).toEqual([])
    expect(unmetFilters({ facts: FACTS, filters: { genre: ['Drama'], decade: ['1990'] } })).toEqual(
      [LISTING_FILTERS.decade],
    )
    expect(
      unmetFilters({ facts: FACTS, filters: { genre: ['Comedy'], decade: ['1990'] } }),
    ).toEqual([LISTING_FILTERS.genre, LISTING_FILTERS.decade])
  })

  it('reads a filter with nothing left picked as left alone', () => {
    expect(unmetFilters({ facts: FACTS, filters: { studio: [] } })).toEqual([])
  })
})

describe('filterToggled', () => {
  it('picks a value, and lets it go when pressed again', () => {
    const drama = filterToggled({ filters: {}, filter: LISTING_FILTERS.genre, value: 'Drama' })
    const both = filterToggled({ filters: drama, filter: LISTING_FILTERS.genre, value: 'Comedy' })
    expect(both).toEqual({ genre: ['Drama', 'Comedy'] })
    expect(pickedCount(both)).toBe(2)
    expect(filterToggled({ filters: both, filter: LISTING_FILTERS.genre, value: 'Drama' })).toEqual(
      {
        genre: ['Comedy'],
      },
    )
  })
})

describe('narrowedBy', () => {
  it('names no filters with nothing picked, and the same picks alike whatever their order', () => {
    expect(narrowedBy()).toEqual({})
    expect(narrowedBy({ genre: [] })).toEqual({})
    expect(narrowedBy({ genre: ['Drama', 'Comedy'], studio: [] })).toEqual({
      filters: { genre: ['Comedy', 'Drama'] },
    })
  })
})

describe('the filters of a query', () => {
  it('writes nothing with nothing picked, and the same picks alike whatever their order', () => {
    expect(filtersParams({})).toEqual({})
    expect(filtersParams({ genre: [] })).toEqual({})
    expect(
      filtersParams({ genre: ['Drama', 'Comedy'], watched: [WATCHED_FILTERS.unwatched] }),
    ).toEqual(filtersParams({ watched: [WATCHED_FILTERS.unwatched], genre: ['Comedy', 'Drama'] }))
  })

  it('reads back what a listing and a page of it write', () => {
    const filters = { genre: ['Sci-Fi & Fantasy', 'A=B'], studio: ['~pathé'] }
    expect(mediaListQuery.decode(mediaListQuery.encode({ filters })).filters).toEqual({
      genre: ['A=B', 'Sci-Fi & Fantasy'],
      studio: ['~pathé'],
    })
    expect(
      listingPageQuery.decode(listingPageQuery.encode({ filters, offset: 60 })).filters?.studio,
    ).toEqual(['~pathé'])
  })

  it('reads anything else as none', () => {
    expect(filtersFrom(undefined)).toEqual({})
    expect(filtersFrom('{')).toEqual({})
    expect(filtersFrom('{"genre":"Drama"}')).toEqual({})
    expect(mediaListQuery.decode({ filters: 'nonsense' })).toEqual({
      search: '',
      sort: MEDIA_SORTS.title,
      seed: 0,
    })
  })
})

describe('scoreFloorLabel', () => {
  it('writes a score as its source does', () => {
    expect(scoreFloorLabel({ floor: 8, source: RATING_SOURCES.imdb })).toBe('8 and up')
    expect(scoreFloorLabel({ floor: 8, source: RATING_SOURCES.metacritic })).toBe('80 and up')
  })
})
