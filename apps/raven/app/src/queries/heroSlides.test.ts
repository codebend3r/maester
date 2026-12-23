import { describe, expect, it } from 'bun:test'

import { ALBUM_TYPES, type AlbumSummary, HERO_TYPES, MATCH_STATES } from '@raven/core'

import { CARD_SUBJECTS } from '@/queries/cards'
import { heroArtLibrariesOf, heroSlidesOf } from '@/queries/heroSlides'
import { ROUTE_TARGETS } from '@/routes'
import { FILMS, HERO, SERIES, homeApi } from '@/test/homeServer'

type BratProps = { coverVersion: string | null }

const brat = ({ coverVersion }: BratProps): AlbumSummary => ({
  id: 31,
  libraryId: FILMS.id,
  title: 'Brat',
  sortTitle: 'Brat',
  year: 2024,
  releaseDate: null,
  type: ALBUM_TYPES.album,
  artists: [{ id: 9, name: 'Charli XCX' }],
  isCompilation: false,
  trackCount: 15,
  duration: 2460,
  coverVersion,
  match: MATCH_STATES.matched,
  addedAt: '2026-11-01T00:00:00.000Z',
})

const slidesOf = (album: AlbumSummary) =>
  heroSlidesOf({
    hero: [{ libraryId: FILMS.id, type: HERO_TYPES.albums, album, line: 'Charli XCX' }],
    libraries: [FILMS],
    arts: new Map(),
    api: homeApi(),
    headersFor: () => ({}),
  })

describe('heroSlidesOf', () => {
  it('lays a curated album out on its cover, opening the album, with nothing to play', () => {
    const [slide] = slidesOf(brat({ coverVersion: 'c31' }))
    expect(slide).toMatchObject({
      key: 'album:31',
      title: 'Brat',
      line: 'Charli XCX',
      facts: ['2024', '15 tracks', '41m'],
      play: null,
      details: { kind: ROUTE_TARGETS.album, albumId: 31 },
      subject: { kind: CARD_SUBJECTS.album, albumId: 31, isOnAlbum: false },
    })
    expect(slide?.poster.uri).toBe(slide?.backdrop.uri)
  })

  it("opens a film's page on the file it shows, in that file's library", () => {
    const [film] = HERO
    if (film?.type !== HERO_TYPES.media) throw new Error('no film first in the hero')
    const [slide] = heroSlidesOf({
      hero: HERO,
      libraries: [FILMS, SERIES],
      arts: new Map(),
      api: homeApi(),
      headersFor: () => ({}),
    })
    expect(slide?.details).toEqual({
      kind: ROUTE_TARGETS.item,
      itemId: film.media.item?.id ?? 0,
      libraryId: film.media.libraryId,
      fileId: film.media.id,
    })
  })

  it('reads the title art of each film and show as the library its slide shows has it', () => {
    expect([...heroArtLibrariesOf(HERO)]).toEqual([
      [41, FILMS.id],
      [5, SERIES.id],
    ])
  })

  it('leaves out an album with no cover', () => {
    expect(slidesOf(brat({ coverVersion: null }))).toEqual([])
  })
})
