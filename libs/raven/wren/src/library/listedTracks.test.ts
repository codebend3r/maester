import { describe, expect, it } from 'bun:test'
import { MATCH_STATES } from '@raven/core'

import {
  LISTED_PAGE,
  albumIdsOf,
  hasNextListedPage,
  inLibraryOrder,
  listedPagesOf,
  listedTracksOf,
  songsOfMedia,
  startAtOf,
  tracksOfSongs,
  unmatchedAlbumsOf,
} from '@/library/listedTracks'
import { AIRBAG, LUCKY, OK_COMPUTER, OK_COMPUTER_PAGE, PARANOID, mediaOf } from '@/testing'

const READ = { failure: null, isRead: true, hasNoMusic: false }
const PAGE_READ = { data: OK_COMPUTER_PAGE, error: null, isSuccess: true, isPending: false }
const PAGE_PENDING = { data: undefined, error: null, isSuccess: false, isPending: true }
const DOWN = new Error('raven is out of reach')

describe('unmatchedAlbumsOf', () => {
  it('keeps the albums no release was found for', () => {
    const unmatched = { ...OK_COMPUTER, id: 8, match: MATCH_STATES.unmatched }
    const pending = { ...OK_COMPUTER, id: 9, match: MATCH_STATES.pending }
    expect(unmatchedAlbumsOf([OK_COMPUTER, unmatched, pending])).toEqual([unmatched])
  })
})

describe('inLibraryOrder', () => {
  it("keeps each library's entries as it sent them", () => {
    expect(inLibraryOrder([3, 1, 2])).toEqual([3, 1, 2])
  })
})

describe('songsOfMedia', () => {
  it('lists each file by its track and album, and none for a file of no album', () => {
    const film = { ...mediaOf(AIRBAG), id: 1, album: null }
    expect(songsOfMedia([mediaOf(AIRBAG), film])).toEqual([
      { id: AIRBAG.id, albumId: OK_COMPUTER.id },
    ])
  })
})

describe('albumIdsOf', () => {
  it('names each album once', () => {
    expect(albumIdsOf(songsOfMedia([mediaOf(AIRBAG), mediaOf(LUCKY)]))).toEqual([OK_COMPUTER.id])
  })
})

describe('tracksOfSongs', () => {
  it("takes the songs from their albums' pages in the songs' order, leaving out one not held", () => {
    const gone = { id: 9999, albumId: OK_COMPUTER.id }
    const songs = [...songsOfMedia([mediaOf(LUCKY), mediaOf(AIRBAG)]), gone]
    expect(tracksOfSongs({ songs, pages: [OK_COMPUTER_PAGE] })).toEqual([LUCKY, AIRBAG])
    expect(tracksOfSongs({ songs, pages: [] })).toEqual([])
  })
})

describe('listedTracksOf', () => {
  it("lists the songs as their albums' tracks, in the songs' order", () => {
    const listed = listedTracksOf({
      songs: songsOfMedia([mediaOf(LUCKY), mediaOf(AIRBAG)]),
      listing: READ,
      albums: [PAGE_READ],
    })
    expect(listed.tracks).toEqual([LUCKY, AIRBAG])
    expect(listed.listing).toEqual(READ)
  })

  it('is not read until every album is, and leaves out a song whose album has not answered', () => {
    const listed = listedTracksOf({
      songs: songsOfMedia([mediaOf(PARANOID)]),
      listing: READ,
      albums: [PAGE_PENDING],
    })
    expect(listed.tracks).toEqual([])
    expect(listed.listing.isRead).toBe(false)
  })

  it("fails with the listing's failure first, else an album's", () => {
    const failed = { data: undefined, error: DOWN, isSuccess: false, isPending: false }
    const own = new Error('no listing')
    expect(listedTracksOf({ songs: [], listing: READ, albums: [failed] }).listing.failure).toBe(
      DOWN,
    )
    expect(
      listedTracksOf({ songs: [], listing: { ...READ, failure: own }, albums: [failed] }).listing
        .failure,
    ).toBe(own)
  })
})

describe('the pages of a list', () => {
  const songs = Array.from({ length: LISTED_PAGE + 5 }, (_, index) => ({
    id: index,
    albumId: OK_COMPUTER.id,
  }))

  it('reads the albums of a page of songs at a time', () => {
    expect(listedPagesOf({ songs, pages: 1 })).toHaveLength(LISTED_PAGE)
    expect(listedPagesOf({ songs, pages: 2 })).toHaveLength(LISTED_PAGE + 5)
  })

  it('reads another page only once the albums asked have answered and songs are left', () => {
    const shown = listedPagesOf({ songs, pages: 1 })
    expect(hasNextListedPage({ songs, shown, albums: [PAGE_READ] })).toBe(true)
    expect(hasNextListedPage({ songs, shown, albums: [PAGE_PENDING] })).toBe(false)
    expect(hasNextListedPage({ songs, shown: songs, albums: [PAGE_READ] })).toBe(false)
  })
})

describe('startAtOf', () => {
  it("starts at the song's place in the whole list, or the top once it is gone", () => {
    expect(startAtOf({ tracks: [LUCKY, AIRBAG], trackId: AIRBAG.id })).toBe(1)
    expect(startAtOf({ tracks: [LUCKY, AIRBAG], trackId: PARANOID.id })).toBe(0)
  })
})
