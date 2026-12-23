import { describe, expect, it } from 'bun:test'
import { SORT_DIRECTIONS, type Studio } from '@/contract'
import {
  DEFAULT_STUDIO_SORT,
  STUDIO_SORT_FIELDS,
  isStudioSort,
  isStudioSortField,
  alsoFromStudio,
  canPlayStudio,
  pickFromStudio,
  searchStudios,
  sortStudios,
  startingStudioSort,
  studioCounts,
  studioItems,
  studioNeighbours,
  studioPath,
  studioStrip,
  studiosPath,
  titleStudio,
} from '@/studios'
import { itemSummary, mediaItem, showEntry } from '@/test/fixtures'

const studio = (overrides: Partial<Studio>): Studio => ({
  key: 'a24',
  name: 'A24',
  tint: null,
  logo: null,
  shows: 0,
  movies: 1,
  ...overrides,
})

const A24 = studio({})
const HBO = studio({ key: 'hbo', name: 'HBO', shows: 5, movies: 2 })
const PATHE = studio({ key: 'pathe', name: 'Pathé', movies: 1 })
const PARAMOUNT_PLUS = studio({ key: 'paramount-plus', name: 'Paramount+', movies: 3 })
const ALL = [PATHE, HBO, A24, PARAMOUNT_PLUS]

const names = (studios: readonly Studio[]): string[] => studios.map(({ name }) => name)

describe("studios' addresses", () => {
  it("are every library's, or one library's under its Studios tab, with the key kept whole", () => {
    expect(studiosPath({ libraryId: null })).toBe('/studios')
    expect(studiosPath({ libraryId: 4 })).toBe('/libraries/4/studios')
    expect(studioPath({ studioKey: 'hbo', libraryId: null })).toBe('/studios/hbo')
    expect(studioPath({ studioKey: '~a/b', libraryId: 4 })).toBe('/libraries/4/studios/~a%2Fb')
  })
})

describe('sorting studios', () => {
  it('starts with the most titles, those with as many by name', () => {
    expect(names(sortStudios({ studios: ALL, sort: DEFAULT_STUDIO_SORT }))).toEqual([
      'HBO',
      'Paramount+',
      'A24',
      'Pathé',
    ])
  })

  it('turns around to the fewest first, those with as many still A to Z', () => {
    const sort = { field: STUDIO_SORT_FIELDS.titles, direction: SORT_DIRECTIONS.ascending }
    expect(names(sortStudios({ studios: ALL, sort }))).toEqual([
      'A24',
      'Pathé',
      'Paramount+',
      'HBO',
    ])
  })

  it('goes by name both ways, A to Z to start with', () => {
    const sort = startingStudioSort(STUDIO_SORT_FIELDS.name)
    const inOrder = ['A24', 'HBO', 'Paramount+', 'Pathé']
    expect(names(sortStudios({ studios: ALL, sort }))).toEqual(inOrder)
    expect(
      names(
        sortStudios({ studios: ALL, sort: { ...sort, direction: SORT_DIRECTIONS.descending } }),
      ),
    ).toEqual(inOrder.toReversed())
  })

  it('knows its own fields', () => {
    expect(isStudioSortField(STUDIO_SORT_FIELDS.name)).toBe(true)
    expect(isStudioSortField('year')).toBe(false)
  })
})

describe('searching studios', () => {
  it('finds a name by any part of it, whatever its case, accents and spaces', () => {
    const found = (query: string) => names(searchStudios({ studios: ALL, query }))
    expect(found('pathe')).toEqual(['Pathé'])
    expect(found(' h b')).toEqual(['HBO'])
    expect(found('par')).toEqual(['Paramount+'])
    expect(found('t+')).toEqual(['Paramount+'])
    expect(found('zzz')).toEqual([])
    expect(found('')).toHaveLength(ALL.length)
  })
})

describe("a studio's neighbours", () => {
  it('are the ones either side, the last leading round to the first', () => {
    const studios = [A24, HBO, PATHE]
    expect(studioNeighbours({ studios, studioKey: 'hbo' })).toEqual({ previous: A24, next: PATHE })
    expect(studioNeighbours({ studios, studioKey: 'a24' })).toEqual({ previous: PATHE, next: HBO })
    expect(studioNeighbours({ studios, studioKey: 'pathe' })).toEqual({ previous: HBO, next: A24 })
  })

  it('speaks of the studio a title was opened from when that is one of its own, else its first', () => {
    const studios = [studio({ key: 'hbo' }), studio({ key: 'a24' })]
    expect(titleStudio({ studios, behind: 'a24' })?.key).toBe('a24')
    expect(titleStudio({ studios, behind: 'hulu' })?.key).toBe('hbo')
    expect(titleStudio({ studios, behind: null })?.key).toBe('hbo')
    expect(titleStudio({ studios: [], behind: 'a24' })).toBeNull()
  })

  it('knows an order the studios can be in from one they cannot', () => {
    expect(
      isStudioSort({ field: STUDIO_SORT_FIELDS.name, direction: SORT_DIRECTIONS.descending }),
    ).toBe(true)
    expect(isStudioSort({ field: 'size', direction: SORT_DIRECTIONS.ascending })).toBe(false)
    expect(isStudioSort({ field: STUDIO_SORT_FIELDS.name, direction: 'sideways' })).toBe(false)
    expect(isStudioSort('name')).toBe(false)
  })

  it('lists the first twenty at the foot of a page, the open one always among them', () => {
    const many = Array.from({ length: 30 }, (_, at) => studio({ key: `s${at}`, name: `S${at}` }))
    const keysOf = (studioKey: string) =>
      studioStrip({ studios: many, studioKey }).map(({ key }) => key)
    expect(keysOf('s3')).toEqual(many.slice(0, 20).map(({ key }) => key))
    expect(keysOf('s25')).toEqual([...many.slice(0, 19).map(({ key }) => key), 's25'])
  })

  it('are none for the only studio, or one not listed', () => {
    expect(studioNeighbours({ studios: [A24], studioKey: 'a24' })).toBeNull()
    expect(studioNeighbours({ studios: [A24, HBO], studioKey: 'fx' })).toBeNull()
  })
})

describe('what a studio holds', () => {
  it('is said by what there is of each', () => {
    expect(studioCounts({ shows: 38, movies: 14 })).toBe('38 shows and 14 movies')
    expect(studioCounts({ shows: 1, movies: 0 })).toBe('1 show')
    expect(studioCounts({ shows: 0, movies: 1 })).toBe('1 movie')
  })

  it('lists its shows before its movies, passing over a file with no title', () => {
    const show = showEntry()
    const movies = [mediaItem({ item: itemSummary({ id: 9 }) }), mediaItem({ item: null })]
    expect(studioItems({ studio: A24, shows: [show], movies }).map(({ id }) => id)).toEqual([
      show.show.id,
      9,
    ])
  })

  it('offers a few others beside one of them, its shows first', () => {
    const show = showEntry()
    const movies = Array.from({ length: 9 }, (_, index) =>
      mediaItem({ id: index, item: itemSummary({ id: 100 + index }) }),
    )
    const titles = { studio: A24, shows: [show], movies }
    const besideMovie = alsoFromStudio({ titles, itemId: 100 })
    expect(studioItems(besideMovie).map(({ id }) => id)).toEqual([
      show.show.id,
      101,
      102,
      103,
      104,
      105,
      106,
      107,
    ])
    expect(alsoFromStudio({ titles, itemId: show.show.id }).shows).toEqual([])
  })

  it("plays one of its movies or a show's next episode, and nothing when none is left", () => {
    const next = mediaItem({ id: 71 })
    const movie = mediaItem({ id: 72 })
    const titles = { studio: A24, shows: [showEntry({ next })], movies: [movie] }
    expect(pickFromStudio({ titles, roll: () => 0 })?.id).toBe(72)
    expect(pickFromStudio({ titles, roll: () => 0.99 })?.id).toBe(71)
    expect(canPlayStudio(titles)).toBe(true)
    const watched = { ...titles, shows: [showEntry({ next: null })], movies: [] }
    expect(pickFromStudio({ titles: watched })).toBeNull()
    expect(canPlayStudio(watched)).toBe(false)
  })
})
