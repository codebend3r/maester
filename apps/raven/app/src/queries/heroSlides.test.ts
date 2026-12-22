import { describe, expect, it } from 'bun:test'

import { ALBUM_TYPES, type AlbumSummary, HERO_TYPES, MATCH_STATES } from '@raven/core'

import { CARD_SUBJECTS } from '@/queries/cards'
import { heroSlidesOf } from '@/queries/heroSlides'
import { ROUTE_TARGETS } from '@/routes'
import { FILMS, homeApi } from '@/test/homeServer'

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

  it('leaves out an album with no cover', () => {
    expect(slidesOf(brat({ coverVersion: null }))).toEqual([])
  })
})
