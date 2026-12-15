import { describe, expect, it } from 'bun:test'
import { QueryClient } from '@tanstack/react-query'
import {
  DEFAULT_SAGA_BACKDROP,
  type Duplicates,
  HOME_SHELF_TYPES,
  SHELF_ORDERS,
  type HistoryEntry,
  type Home,
  type HomeSearch,
  type ItemDetails,
  type ItemSummary,
  type Library,
  MEDIA_SORTS,
  type ListingIndex,
  type MediaItem,
  type MediaPage,
  type PosterEntry,
  type Saga,
  type ShowListing,
  type ShowListingIndex,
  type ShowPage,
} from '@raven/core'
import {
  favouriteEdits,
  itemFavouriteEdits,
  librarySettingsEdits,
  spotEdits,
  watchedEdits,
  withoutEntry,
} from '@/query/edits'
import type { Edit } from '@/query/optimistic'
import { queryKeys } from '@/query/queryClient'
import { HISTORY_SHOWS } from '@/query/ravenQueries'
import { itemDetails, itemSummary, library, matchedMovie, mediaItem } from '@/test/fixtures'

type ApplyProps = { client: QueryClient; edits: readonly Edit[] }

const apply = ({ client, edits }: ApplyProps): void =>
  edits.flatMap((change) => change.plan(client)).forEach(({ write }) => write())

const LISTING = queryKeys.media({ libraryId: 2, search: '', sort: MEDIA_SORTS.title, seed: 0 })

const SHOWS = queryKeys.shows({ libraryId: 2, search: '', sort: MEDIA_SORTS.title, seed: 0 })

// Two files on the movie's one card, and a third on a card of its own after a split.
const cardFile = matchedMovie({ id: 7, versions: 2, position: 40 })
const otherFile = matchedMovie({ id: 8, versions: 2, position: 12 })
const splitFile = matchedMovie({ id: 9, card: 'final', position: 5 })
const anotherMovie = matchedMovie({ id: 10, item: itemSummary({ id: 41 }), position: 3 })
const abroad = matchedMovie({ id: 11, libraryId: 3, position: 9 })

const entry = (media: MediaItem): PosterEntry => ({ media, poster: null })

const home = (overrides: Partial<Home> = {}): Home => ({
  inProgress: [],
  shelves: [],
  ...overrides,
})

const historyEntry = (media: MediaItem): HistoryEntry => ({
  media,
  lastPlayedAt: '2026-10-01T00:00:00.000Z',
  plays: 1,
  furthest: 100,
  watched: false,
  marked: false,
  poster: null,
})

describe('watchedEdits', () => {
  it('sets the flag on every file of the card, not on another card of the movie or another movie', () => {
    const client = new QueryClient()
    client.setQueryData(LISTING, [cardFile, otherFile, splitFile, anotherMovie])
    apply({ client, edits: watchedEdits({ media: cardFile, watched: true }) })
    expect(client.getQueryData<MediaItem[]>(LISTING)).toEqual([
      { ...cardFile, watched: true, position: 0 },
      { ...otherFile, watched: true, position: 0 },
      splitFile,
      anotherMovie,
    ])
  })

  it('matches a file with no item only by itself', () => {
    const client = new QueryClient()
    const lone = mediaItem({ id: 20, position: 10 })
    const neighbour = mediaItem({ id: 21, position: 10 })
    client.setQueryData(LISTING, [lone, neighbour])
    apply({ client, edits: watchedEdits({ media: lone, watched: true }) })
    expect(client.getQueryData<MediaItem[]>(LISTING)).toEqual([
      { ...lone, watched: true, position: 0 },
      neighbour,
    ])
  })

  it('takes the flag off and still zeroes the position when unwatching', () => {
    const client = new QueryClient()
    const watched = { ...cardFile, watched: true, position: 20 }
    client.setQueryData(LISTING, [watched])
    apply({ client, edits: watchedEdits({ media: watched, watched: false }) })
    expect(client.getQueryData<MediaItem[]>(LISTING)).toEqual([
      { ...watched, watched: false, position: 0 },
    ])
  })

  it('zeroes the position and drops the card from In progress, in its library and on home', () => {
    const client = new QueryClient()
    client.setQueryData(queryKeys.inProgress(2), [entry(cardFile), entry(anotherMovie)])
    client.setQueryData(queryKeys.home, home({ inProgress: [entry(otherFile), entry(abroad)] }))
    apply({ client, edits: watchedEdits({ media: cardFile, watched: true }) })
    expect(client.getQueryData<PosterEntry[]>(queryKeys.inProgress(2))).toEqual([
      entry(anotherMovie),
    ])
    expect(client.getQueryData<Home>(queryKeys.home)!.inProgress).toEqual([entry(abroad)])
  })

  it('marks the video, its shelf and its favourites entry', () => {
    const client = new QueryClient()
    client.setQueryData(queryKeys.mediaItem(7), cardFile)
    client.setQueryData(queryKeys.favourites, [entry(cardFile), entry(abroad)])
    client.setQueryData(
      queryKeys.home,
      home({
        shelves: [{ libraryId: 2, type: HOME_SHELF_TYPES.media, media: [cardFile, anotherMovie] }],
      }),
    )
    apply({ client, edits: watchedEdits({ media: cardFile, watched: true }) })
    const marked = { ...cardFile, watched: true, position: 0 }
    expect(client.getQueryData<MediaItem>(queryKeys.mediaItem(7))).toEqual(marked)
    expect(client.getQueryData<PosterEntry[]>(queryKeys.favourites)).toEqual([
      entry(marked),
      entry(abroad),
    ])
    expect(client.getQueryData<Home>(queryKeys.home)!.shelves).toEqual([
      { libraryId: 2, type: HOME_SHELF_TYPES.media, media: [marked, anotherMovie] },
    ])
  })

  it("marks the video on its library's own home shelf, in either order, and in progress", () => {
    const client = new QueryClient()
    const key = queryKeys.homeRow({ libraryId: 2, order: SHELF_ORDERS.released })
    client.setQueryData(key, {
      libraryId: 2,
      type: HOME_SHELF_TYPES.media,
      media: [anotherMovie, cardFile],
    })
    apply({ client, edits: watchedEdits({ media: cardFile, watched: true }) })
    expect(client.getQueryData(key)).toEqual({
      libraryId: 2,
      type: HOME_SHELF_TYPES.media,
      media: [anotherMovie, { ...cardFile, watched: true, position: 0 }],
    })
  })

  it('covers sagas, duplicates, history and the item versions', () => {
    const client = new QueryClient()
    const marked = { ...cardFile, watched: true, position: 0 }
    const saga: Saga = {
      tmdbId: 's1',
      name: 'Saga',
      backdrop: DEFAULT_SAGA_BACKDROP,
      media: [cardFile, anotherMovie],
    }
    const duplicates: Duplicates = [
      {
        itemId: 40,
        cards: [
          {
            entry: entry(cardFile),
            files: [
              { media: cardFile, cut: null },
              { media: otherFile, cut: null },
            ],
          },
        ],
      },
    ]
    const history = queryKeys.history({ libraryId: 2, show: HISTORY_SHOWS.all, limit: 50 })
    client.setQueryData(queryKeys.sagas(2), [saga])
    client.setQueryData(queryKeys.duplicates(2), duplicates)
    client.setQueryData(history, [historyEntry(cardFile), historyEntry(anotherMovie)])
    client.setQueryData(
      queryKeys.item(40),
      itemDetails({ id: 40, versions: [cardFile, splitFile] }),
    )
    apply({ client, edits: watchedEdits({ media: cardFile, watched: true }) })
    expect(client.getQueryData<Saga[]>(queryKeys.sagas(2))!.at(0)!.media).toEqual([
      marked,
      anotherMovie,
    ])
    const [card] = client.getQueryData<Duplicates>(queryKeys.duplicates(2))?.at(0)?.cards ?? []
    expect(card!.entry.media).toEqual(marked)
    expect(card!.files.map((file) => file.media)).toEqual([
      marked,
      { ...otherFile, watched: true, position: 0 },
    ])
    expect(client.getQueryData<HistoryEntry[]>(history)!.map((each) => each.media)).toEqual([
      marked,
      anotherMovie,
    ])
    expect(client.getQueryData<ItemDetails>(queryKeys.item(40))!.versions).toEqual([
      marked,
      splitFile,
    ])
  })

  it('hands back the same data where nothing changes', () => {
    const client = new QueryClient()
    const settled = { ...cardFile, watched: true, position: 0 }
    const listing = [settled, anotherMovie]
    const inProgress = [entry(anotherMovie)]
    client.setQueryData(LISTING, listing)
    client.setQueryData(queryKeys.inProgress(2), inProgress)
    const plans = watchedEdits({ media: settled, watched: true }).flatMap((change) =>
      change.plan(client),
    )
    expect(plans).toEqual([])
    apply({ client, edits: watchedEdits({ media: settled, watched: true }) })
    expect(client.getQueryData<MediaItem[]>(LISTING)).toBe(listing)
    expect(client.getQueryData<PosterEntry[]>(queryKeys.inProgress(2))).toBe(inProgress)
  })
})

describe('watchedEdits on a TV library', () => {
  it('marks the files not matched that its show listings carry', () => {
    const client = new QueryClient()
    const lone = mediaItem({ id: 20, position: 10 })
    const listing: ShowListing = { shows: [], unmatched: [lone, mediaItem({ id: 21 })] }
    client.setQueryData(SHOWS, listing)
    client.setQueryData(queryKeys.unmatched(2), [lone])
    apply({ client, edits: watchedEdits({ media: lone, watched: true }) })
    const marked = { ...lone, watched: true, position: 0 }
    expect(client.getQueryData<ShowListing>(SHOWS)!.unmatched).toEqual([
      marked,
      mediaItem({ id: 21 }),
    ])
    expect(client.getQueryData<MediaItem[]>(queryKeys.unmatched(2))).toEqual([marked])
  })
})

describe('edits on a listing read a page at a time', () => {
  const page = { libraryId: 2, search: '', sort: MEDIA_SORTS.title, seed: 0 }
  const FIRST = queryKeys.mediaPage({ ...page, offset: 0 })
  const SECOND = queryKeys.mediaPage({ ...page, offset: 60 })
  const INDEX = queryKeys.mediaIndex(page)
  const SHOW_INDEX = queryKeys.showIndex(page)
  const SHOW_PAGE = queryKeys.showPage({ ...page, offset: 0 })

  it('marks the card on whichever page holds it, and leaves the other pages and the index alone', () => {
    const client = new QueryClient()
    const first: MediaPage = { total: 3, items: [cardFile, anotherMovie] }
    const second: MediaPage = { total: 3, items: [splitFile] }
    const index: ListingIndex = { total: 3, jumps: null }
    client.setQueryData(LISTING, [cardFile, anotherMovie, splitFile])
    client.setQueryData(FIRST, first)
    client.setQueryData(SECOND, second)
    client.setQueryData(INDEX, index)
    apply({ client, edits: watchedEdits({ media: cardFile, watched: true }) })
    const marked = { ...cardFile, watched: true, position: 0 }
    expect(client.getQueryData<MediaPage>(FIRST)).toEqual({
      total: 3,
      items: [marked, anotherMovie],
    })
    expect(client.getQueryData<MediaPage>(SECOND)).toBe(second)
    expect(client.getQueryData<ListingIndex>(INDEX)).toBe(index)
    expect(client.getQueryData<MediaItem[]>(LISTING)).toEqual([marked, anotherMovie, splitFile])
  })

  it('hearts a file not matched in the show index, beside the show pages it leaves alone', () => {
    const client = new QueryClient()
    const lone = mediaItem({ id: 20 })
    const shows: ShowPage = { total: 0, shows: [] }
    const index: ShowListingIndex = { total: 0, jumps: null, unmatched: [lone] }
    client.setQueryData(SHOWS, { shows: [], unmatched: [lone] } satisfies ShowListing)
    client.setQueryData(SHOW_PAGE, shows)
    client.setQueryData(SHOW_INDEX, index)
    apply({ client, edits: favouriteEdits({ media: lone, favourite: true }) })
    const marked = { ...lone, favourite: true }
    expect(client.getQueryData<ShowListingIndex>(SHOW_INDEX)!.unmatched).toEqual([marked])
    expect(client.getQueryData<ShowListing>(SHOWS)!.unmatched).toEqual([marked])
    expect(client.getQueryData<ShowPage>(SHOW_PAGE)).toBe(shows)
  })
})

describe('favouriteEdits', () => {
  it('marks the video wherever it shows, and its item versions', () => {
    const client = new QueryClient()
    const shows: ShowListing = { shows: [], unmatched: [cardFile] }
    client.setQueryData(queryKeys.mediaItem(7), cardFile)
    client.setQueryData(LISTING, [cardFile, anotherMovie])
    client.setQueryData(SHOWS, shows)
    client.setQueryData(queryKeys.unmatched(2), [cardFile])
    client.setQueryData(queryKeys.inProgress(2), [entry(cardFile)])
    client.setQueryData(queryKeys.favourites, [entry(anotherMovie)])
    client.setQueryData(queryKeys.libraryFavourites(2), [])
    client.setQueryData(
      queryKeys.home,
      home({
        inProgress: [entry(cardFile)],
        shelves: [{ libraryId: 2, type: HOME_SHELF_TYPES.media, media: [cardFile] }],
      }),
    )
    client.setQueryData(queryKeys.homeSearch('bus'), [
      { libraryId: 2, type: HOME_SHELF_TYPES.media, media: [cardFile] },
    ])
    client.setQueryData(queryKeys.item(40), itemDetails({ id: 40, versions: [cardFile] }))
    apply({ client, edits: favouriteEdits({ media: cardFile, favourite: true }) })
    const marked = { ...cardFile, favourite: true }
    expect(client.getQueryData<MediaItem>(queryKeys.mediaItem(7))).toEqual(marked)
    expect(client.getQueryData<MediaItem[]>(LISTING)).toEqual([marked, anotherMovie])
    expect(client.getQueryData<ShowListing>(SHOWS)!.unmatched).toEqual([marked])
    expect(client.getQueryData<MediaItem[]>(queryKeys.unmatched(2))).toEqual([marked])
    expect(client.getQueryData<PosterEntry[]>(queryKeys.inProgress(2))).toEqual([entry(marked)])
    expect(client.getQueryData<Home>(queryKeys.home)).toEqual(
      home({
        inProgress: [entry(marked)],
        shelves: [{ libraryId: 2, type: HOME_SHELF_TYPES.media, media: [marked] }],
      }),
    )
    expect(client.getQueryData<HomeSearch>(queryKeys.homeSearch('bus'))).toEqual([
      { libraryId: 2, type: HOME_SHELF_TYPES.media, media: [marked] },
    ])
    expect(client.getQueryData<ItemDetails>(queryKeys.item(40))!.versions).toEqual([marked])
  })

  it('takes an unmarked video off the favourites, and leaves lists without it alone', () => {
    const client = new QueryClient()
    const favourite = { ...cardFile, favourite: true }
    const others = [entry(anotherMovie)]
    client.setQueryData(queryKeys.favourites, [entry(favourite), entry(anotherMovie)])
    client.setQueryData(queryKeys.libraryFavourites(2), others)
    apply({ client, edits: favouriteEdits({ media: favourite, favourite: false }) })
    expect(client.getQueryData<PosterEntry[]>(queryKeys.favourites)).toEqual(others)
    expect(client.getQueryData<PosterEntry[]>(queryKeys.libraryFavourites(2))).toBe(others)
  })
})

describe('spotEdits', () => {
  const playing = matchedMovie({ id: 12, duration: 6000, position: 0 })

  it("leads In progress, the library's and home's, with the video at its spot", () => {
    const client = new QueryClient()
    client.setQueryData(queryKeys.home, home({ inProgress: [entry(anotherMovie)] }))
    client.setQueryData(queryKeys.homeInProgress, [entry(anotherMovie), entry(playing)])
    client.setQueryData(queryKeys.inProgress(2), [])
    apply({ client, edits: spotEdits({ media: playing, position: 300 }) })

    const spot = entry({ ...playing, position: 300 })
    expect(client.getQueryData<Home>(queryKeys.home)?.inProgress).toEqual([
      spot,
      entry(anotherMovie),
    ])
    expect(client.getQueryData(queryKeys.homeInProgress)).toEqual([spot, entry(anotherMovie)])
    expect(client.getQueryData(queryKeys.inProgress(2))).toEqual([spot])
  })

  it('leaves the first few seconds and the end for the server to say', () => {
    expect(spotEdits({ media: playing, position: 3 })).toEqual([])
    expect(spotEdits({ media: playing, position: 5800 })).toEqual([])
  })
})

describe('itemFavouriteEdits', () => {
  it('marks the item page and keeps Favourites for the reading again', () => {
    const client = new QueryClient()
    const titles = [itemSummary({ id: 41 })]
    client.setQueryData(queryKeys.item(40), itemDetails({ id: 40 }))
    client.setQueryData(queryKeys.favouriteTitles, titles)
    apply({ client, edits: itemFavouriteEdits({ item: itemDetails({ id: 40 }), favourite: true }) })
    expect(client.getQueryData<ItemDetails>(queryKeys.item(40))!.favourite).toBe(true)
    expect(client.getQueryData<ItemSummary[]>(queryKeys.favouriteTitles)).toBe(titles)
  })

  it("takes an unmarked item off Favourites, and off each library's favourites", () => {
    const client = new QueryClient()
    const item = itemDetails({ id: 40, favourite: true })
    client.setQueryData(queryKeys.item(40), item)
    client.setQueryData(queryKeys.favouriteTitles, [
      itemSummary({ id: 40 }),
      itemSummary({ id: 41 }),
    ])
    client.setQueryData(queryKeys.libraryFavouriteTitles(2), [itemSummary({ id: 40 })])
    apply({ client, edits: itemFavouriteEdits({ item, favourite: false }) })
    expect(client.getQueryData<ItemDetails>(queryKeys.item(40))!.favourite).toBe(false)
    expect(client.getQueryData<ItemSummary[]>(queryKeys.favouriteTitles)).toEqual([
      itemSummary({ id: 41 }),
    ])
    expect(client.getQueryData<ItemSummary[]>(queryKeys.libraryFavouriteTitles(2))).toEqual([])
  })
})

describe('librarySettingsEdits', () => {
  it('changes the library on its page and in the list, and no other library', () => {
    const client = new QueryClient()
    const other = library({ id: 3 })
    client.setQueryData(queryKeys.library(2), library())
    client.setQueryData(queryKeys.libraries, [library(), other])
    apply({ client, edits: librarySettingsEdits({ libraryId: 2, change: { inHero: false } }) })
    expect(client.getQueryData<Library>(queryKeys.library(2))!.settings.inHero).toBe(false)
    const [changed, untouched] = client.getQueryData<Library[]>(queryKeys.libraries) ?? []
    expect(changed!.settings.inHero).toBe(false)
    expect(untouched).toBe(other)
  })
})

describe('withoutEntry', () => {
  it('drops the entries of the video, and only those', () => {
    expect(
      withoutEntry({ entries: [entry(cardFile), entry(anotherMovie)], id: cardFile.id }),
    ).toEqual([entry(anotherMovie)])
  })
})
