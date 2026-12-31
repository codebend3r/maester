import { describe, expect, it } from 'bun:test'

import {
  FILMOGRAPHY_DEPARTMENTS,
  ITEM_TYPES,
  SESSION_KINDS,
  SESSION_PARAMS,
  UPCOMING_SHELVES,
} from '@raven/core'

import { LIBRARY_PAGES } from '@/libraryPages'
import {
  APP_ROUTES,
  APP_ROUTE_PARAMS,
  ROUTE_TARGETS,
  hrefOf,
  searchHrefOf,
  secondsOf,
  studiosHrefOf,
} from '@/routes'

describe('hrefOf', () => {
  it("opens an item's page, naming its library and file only when it has them", () => {
    expect(hrefOf({ kind: ROUTE_TARGETS.item, itemId: 40, libraryId: null, fileId: null })).toEqual(
      { pathname: APP_ROUTES.item, params: { [APP_ROUTE_PARAMS.id]: '40' } },
    )
    expect(hrefOf({ kind: ROUTE_TARGETS.item, itemId: 40, libraryId: 1, fileId: 20 })).toEqual({
      pathname: APP_ROUTES.item,
      params: {
        [APP_ROUTE_PARAMS.id]: '40',
        [APP_ROUTE_PARAMS.library]: '1',
        [APP_ROUTE_PARAMS.file]: '20',
      },
    })
  })

  it("opens an item's Edit images on the library it was opened in, and a split card's file", () => {
    expect(
      hrefOf({ kind: ROUTE_TARGETS.images, itemId: 40, libraryId: null, fileId: null }),
    ).toEqual({ pathname: APP_ROUTES.itemImages, params: { [APP_ROUTE_PARAMS.id]: '40' } })
    expect(hrefOf({ kind: ROUTE_TARGETS.images, itemId: 40, libraryId: 1, fileId: 20 })).toEqual({
      pathname: APP_ROUTES.itemImages,
      params: {
        [APP_ROUTE_PARAMS.id]: '40',
        [APP_ROUTE_PARAMS.library]: '1',
        [APP_ROUTE_PARAMS.file]: '20',
      },
    })
  })

  it("plays a saga's film in its session, so the next is the saga's", () => {
    expect(
      hrefOf({
        kind: ROUTE_TARGETS.play,
        mediaId: 20,
        at: 0,
        session: { kind: SESSION_KINDS.saga, sagaId: '10' },
      }),
    ).toEqual({
      pathname: APP_ROUTES.play,
      params: {
        [APP_ROUTE_PARAMS.mediaId]: '20',
        [SESSION_PARAMS.session]: SESSION_KINDS.saga,
        [SESSION_PARAMS.scope]: '10',
      },
    })
  })

  it("opens a saga's page by its collection's id, naming the library that lists it", () => {
    expect(hrefOf({ kind: ROUTE_TARGETS.saga, libraryId: 1, sagaId: '119' })).toEqual({
      pathname: APP_ROUTES.saga,
      params: { [APP_ROUTE_PARAMS.id]: '119', [APP_ROUTE_PARAMS.library]: '1' },
    })
  })

  it('opens a title still to come on its own Coming soon page', () => {
    expect(
      hrefOf({ kind: ROUTE_TARGETS.upcoming, title: { type: ITEM_TYPES.movie, tmdbId: '603' } }),
    ).toEqual({
      pathname: APP_ROUTES.comingSoonTitle,
      params: { [APP_ROUTE_PARAMS.type]: ITEM_TYPES.movie, [APP_ROUTE_PARAMS.tmdbId]: '603' },
    })
  })

  it("opens one of Requests' shelves on its own page, at the path the web keeps it", () => {
    expect(
      hrefOf({ kind: ROUTE_TARGETS.upcomingShelf, shelf: UPCOMING_SHELVES.documentaries }),
    ).toEqual({
      pathname: APP_ROUTES.comingSoonShelf,
      params: { [APP_ROUTE_PARAMS.shelf]: UPCOMING_SHELVES.documentaries },
    })
  })

  it("opens a person's page by raven's id for them, at the path the web keeps it", () => {
    expect(
      hrefOf({
        kind: ROUTE_TARGETS.person,
        personId: 7,
        department: FILMOGRAPHY_DEPARTMENTS.directing,
      }),
    ).toEqual({
      pathname: APP_ROUTES.person,
      params: {
        [APP_ROUTE_PARAMS.id]: '7',
        [APP_ROUTE_PARAMS.credits]: FILMOGRAPHY_DEPARTMENTS.directing,
      },
    })
  })

  it('plays a file, from the spot Resume names', () => {
    expect(hrefOf({ kind: ROUTE_TARGETS.play, mediaId: 20, at: 0 })).toEqual({
      pathname: APP_ROUTES.play,
      params: { [APP_ROUTE_PARAMS.mediaId]: '20' },
    })
    expect(hrefOf({ kind: ROUTE_TARGETS.play, mediaId: 20, at: 3000.5 })).toEqual({
      pathname: APP_ROUTES.play,
      params: { [APP_ROUTE_PARAMS.mediaId]: '20', [APP_ROUTE_PARAMS.at]: '3000.5' },
    })
  })

  it('opens a library, on a search only when it is handed one', () => {
    expect(hrefOf({ kind: ROUTE_TARGETS.library, libraryId: 2, query: '' })).toEqual({
      pathname: APP_ROUTES.library,
      params: { [APP_ROUTE_PARAMS.id]: '2' },
    })
    expect(hrefOf({ kind: ROUTE_TARGETS.library, libraryId: 2, query: 'dune' })).toEqual({
      pathname: APP_ROUTES.library,
      params: { [APP_ROUTE_PARAMS.id]: '2', [APP_ROUTE_PARAMS.query]: 'dune' },
    })
  })
})

describe('hrefOf for studios', () => {
  it("opens a studio's page, naming the library only when its titles alone are asked for", () => {
    expect(hrefOf({ kind: ROUTE_TARGETS.studio, studioKey: 'n213', libraryId: null })).toEqual({
      pathname: APP_ROUTES.studio,
      params: { [APP_ROUTE_PARAMS.studioKey]: 'n213' },
    })
    expect(hrefOf({ kind: ROUTE_TARGETS.studio, studioKey: 'n213', libraryId: 2 })).toEqual({
      pathname: APP_ROUTES.studio,
      params: { [APP_ROUTE_PARAMS.studioKey]: 'n213', [APP_ROUTE_PARAMS.library]: '2' },
    })
  })

  it("names the studio an item's page was opened from", () => {
    expect(
      hrefOf({
        kind: ROUTE_TARGETS.item,
        itemId: 40,
        libraryId: null,
        fileId: null,
        studioKey: 'n213',
      }),
    ).toEqual({
      pathname: APP_ROUTES.item,
      params: { [APP_ROUTE_PARAMS.id]: '40', [APP_ROUTE_PARAMS.studio]: 'n213' },
    })
  })

  it("lists every library's studios on their own page, and one library's on its Studios page", () => {
    expect(studiosHrefOf({ libraryId: null })).toEqual({ pathname: APP_ROUTES.studios, params: {} })
    expect(studiosHrefOf({ libraryId: 2 })).toEqual({
      pathname: APP_ROUTES.library,
      params: { [APP_ROUTE_PARAMS.id]: '2', [APP_ROUTE_PARAMS.page]: LIBRARY_PAGES.studios },
    })
  })
})

describe('hrefOf for music', () => {
  it('opens a playlist by id', () => {
    expect(hrefOf({ kind: ROUTE_TARGETS.playlist, playlistId: 4 })).toEqual({
      pathname: APP_ROUTES.playlist,
      params: { [APP_ROUTE_PARAMS.id]: '4' },
    })
  })

  it('opens an album and an artist by id', () => {
    expect(hrefOf({ kind: ROUTE_TARGETS.album, albumId: 7 })).toEqual({
      pathname: APP_ROUTES.album,
      params: { [APP_ROUTE_PARAMS.id]: '7' },
    })
    expect(hrefOf({ kind: ROUTE_TARGETS.artist, artistId: 3 })).toEqual({
      pathname: APP_ROUTES.artist,
      params: { [APP_ROUTE_PARAMS.id]: '3' },
    })
  })
})

describe('secondsOf', () => {
  it('reads a spot in seconds from a route param, and 0 for anything else', () => {
    expect(secondsOf('3000.5')).toBe(3000.5)
    expect(secondsOf(undefined)).toBe(0)
    expect(secondsOf(['12', '13'])).toBe(0)
    expect(secondsOf('-4')).toBe(0)
    expect(secondsOf('Infinity')).toBe(0)
    expect(secondsOf('soon')).toBe(0)
  })
})

describe('searchHrefOf', () => {
  it('opens the search on what was typed, and on nothing for an empty field', () => {
    expect(searchHrefOf('dune')).toEqual({
      pathname: APP_ROUTES.search,
      params: { [APP_ROUTE_PARAMS.query]: 'dune' },
    })
    expect(searchHrefOf('')).toEqual({ pathname: APP_ROUTES.search, params: {} })
  })
})
