import { describe, expect, it } from 'bun:test'

import { STUDIOS_COPY, STUDIO_ART_KINDS } from '@raven/core'

import type { ShelfCard } from '@/queries/cards'
import { alsoFromShelfOf, studioPaneOf, studioSectionsOf } from '@/queries/studioCards'
import { ROUTE_TARGETS } from '@/routes'
import { FILMS, homeApi } from '@/test/homeServer'
import {
  BEACON,
  BEACON_TITLES,
  HARBOUR,
  LANTERN,
  SLOW_HARBOUR,
  STUDIOS,
  TIDEWATER,
} from '@/test/studioServer'

const PICTURES = { api: homeApi(), headersFor: () => ({}) }

const titlesOf = (cards: readonly ShelfCard[]): string[] => cards.map(({ title }) => title)

describe('studioSectionsOf', () => {
  it('makes a tile of each studio, with its counts, opening its page on the library asked for', () => {
    const [section] = studioSectionsOf({ studios: STUDIOS, libraryId: FILMS.id, ...PICTURES })
    const [beacon, harbour] = section?.cards ?? []
    expect(beacon?.line).toBe('1 show and 2 movies')
    expect(beacon?.studio?.logo?.aspect).toBe(4)
    expect(beacon?.target).toEqual({
      kind: ROUTE_TARGETS.studio,
      studioKey: BEACON.key,
      libraryId: FILMS.id,
    })
    expect(harbour?.studio).toEqual({ name: HARBOUR.name, tint: null, logo: null })
  })

  it('makes nothing of no studio', () => {
    expect(studioSectionsOf({ studios: [], libraryId: null, ...PICTURES })).toEqual([])
  })
})

describe('alsoFromShelfOf', () => {
  it("shows the studio's other titles, the page's own left out", () => {
    const shelf = alsoFromShelfOf({
      itemId: SLOW_HARBOUR.item?.id ?? 0,
      titles: BEACON_TITLES,
      ...PICTURES,
    })
    expect(shelf?.title).toBe(STUDIOS_COPY.alsoFrom(BEACON.name))
    expect(titlesOf(shelf?.cards ?? [])).toEqual(['Tidewater', 'Night Ferry'])
  })

  it('is left out for a studio with nothing else', () => {
    const titles = { studio: LANTERN, shows: [], movies: [SLOW_HARBOUR] }
    expect(alsoFromShelfOf({ itemId: SLOW_HARBOUR.item?.id ?? 0, titles, ...PICTURES })).toBeNull()
  })
})

describe('studioPaneOf', () => {
  it('shows the studio before its titles are read, with the ones either side', () => {
    const pane = studioPaneOf({ studio: BEACON, titles: null, studios: STUDIOS, ...PICTURES })
    expect(pane.counts).toBe('1 show and 2 movies')
    expect(pane.shelves).toEqual([])
    expect(pane.behind.pictures).toEqual([])
    expect(pane.steps?.previous.studioKey).toBe(LANTERN.key)
    expect(pane.steps?.next.studioKey).toBe(HARBOUR.key)
  })

  it('has no way on from the only studio', () => {
    const pane = studioPaneOf({ studio: BEACON, titles: null, studios: [BEACON], ...PICTURES })
    expect(pane.steps).toBeNull()
    expect(pane.strip).toEqual([])
  })

  it("lists the studios to go straight to in the wall's order, itself marked", () => {
    const pane = studioPaneOf({ studio: HARBOUR, titles: null, studios: STUDIOS, ...PICTURES })
    expect(pane.strip.map(({ studioKey, isOpen }) => [studioKey, isOpen])).toEqual([
      [BEACON.key, false],
      [HARBOUR.key, true],
      [LANTERN.key, false],
    ])
  })

  it('says how many shows and how many movies stand under each heading', () => {
    const { shelves } = studioPaneOf({
      studio: BEACON,
      titles: BEACON_TITLES,
      studios: STUDIOS,
      ...PICTURES,
    })
    expect(shelves.map(({ count }) => count)).toEqual(['1 show', '2 movies'])
  })

  it("stands the newest show's backdrop behind it, or posters where no title has one", () => {
    const paneFor = (titles: typeof BEACON_TITLES) =>
      studioPaneOf({ studio: BEACON, titles, studios: STUDIOS, ...PICTURES })
    const bare = {
      studio: BEACON,
      shows: [{ ...TIDEWATER, show: { ...TIDEWATER.show, backdropVersion: null } }],
      movies: [],
    }
    expect(paneFor(BEACON_TITLES).behind.kind).toBe(STUDIO_ART_KINDS.backdrop)
    expect(paneFor(BEACON_TITLES).behind.pictures).toHaveLength(1)
    expect(paneFor(bare).behind.kind).toBe(STUDIO_ART_KINDS.posters)
  })

  it('leads each title back to the studio it was opened from', () => {
    const { shelves } = studioPaneOf({
      studio: BEACON,
      titles: BEACON_TITLES,
      studios: STUDIOS,
      ...PICTURES,
    })
    const targets = shelves.flatMap(({ cards }) => cards.map(({ target }) => target))
    expect(targets).toHaveLength(3)
    targets.forEach((target) => expect(target).toMatchObject({ studioKey: BEACON.key }))
  })
})
