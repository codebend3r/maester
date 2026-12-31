import { describe, expect, it } from 'bun:test'

import { createApiClient } from '@/apiClient'
import { ITEM_IMAGE_KINDS, type ItemImageKind } from '@/contract'
import { pictureUrlForWidth } from '@/pictureWidths'
import { respond } from '@/test/apiClientFakes'

const NAS = 'http://nas:8484'

const api = createApiClient({ fetch: async () => respond({}), baseUrl: NAS })

const itemPicture = (kind: ItemImageKind): string =>
  api.itemImageUrl({ id: 4, kind, version: 'abc' }) ?? ''

describe('pictureUrlForWidth', () => {
  it.each([
    { kind: ITEM_IMAGE_KINDS.logo, width: 60, asks: '?w=92' },
    { kind: ITEM_IMAGE_KINDS.logo, width: 222, asks: '?w=300' },
    { kind: ITEM_IMAGE_KINDS.logo, width: 385, asks: '' },
    { kind: ITEM_IMAGE_KINDS.logo, width: 640, asks: '?w=780' },
    { kind: ITEM_IMAGE_KINDS.logo, width: 1032, asks: '?w=1280' },
    { kind: ITEM_IMAGE_KINDS.backdrop, width: 600, asks: '?w=780' },
    { kind: ITEM_IMAGE_KINDS.backdrop, width: 1000, asks: '' },
    { kind: ITEM_IMAGE_KINDS.backdrop, width: 1824, asks: '?w=1920' },
    { kind: ITEM_IMAGE_KINDS.poster, width: 280, asks: '?w=342' },
    { kind: ITEM_IMAGE_KINDS.poster, width: 501, asks: '?w=780' },
    { kind: ITEM_IMAGE_KINDS.still, width: 480, asks: '?w=1280' },
  ])('asks for a $kind drawn $width wide at the least width that covers it', (picture) => {
    const url = itemPicture(picture.kind)
    expect(pictureUrlForWidth({ url, width: picture.width })).toBe(`${url}${picture.asks}`)
  })

  it('asks for the widest there is where none covers the room', () => {
    const url = itemPicture(ITEM_IMAGE_KINDS.backdrop)
    expect(pictureUrlForWidth({ url, width: 3840 })).toBe(`${url}?w=1920`)
  })

  it('counts a width a rounding error over one served as that one', () => {
    const url = itemPicture(ITEM_IMAGE_KINDS.logo)
    expect(pictureUrlForWidth({ url, width: 500.0001 })).toBe(url)
  })

  it("asks for a studio's logo at a logo's widths", () => {
    const url = api.studioLogoUrl({ key: 'a24', version: 'v' })
    expect(pictureUrlForWidth({ url, width: 105 })).toBe(`${url}?w=185`)
    expect(pictureUrlForWidth({ url, width: 400 })).toBe(url)
  })

  it("asks for an album's cover up to its large width", () => {
    const url = api.albumCoverUrl({ albumId: 7, coverVersion: 'v1' }) ?? ''
    expect(pictureUrlForWidth({ url, width: 120 })).toBe(`${url}?w=185`)
    expect(pictureUrlForWidth({ url, width: 560 })).toBe(`${url}?w=1000`)
  })

  it("asks for TMDB's posters up to their large width", () => {
    const { src } = api.tmdbPosterSources('/a.jpg')
    expect(pictureUrlForWidth({ url: src, width: 100 })).toBe(`${src}?w=185`)
    expect(pictureUrlForWidth({ url: src, width: 400 })).toBe(src)
    expect(pictureUrlForWidth({ url: src, width: 540 })).toBe(`${src}?w=780`)
  })

  it("never asks for TMDB's backdrops under the width the server fetches ahead", () => {
    const { src } = api.tmdbBackdropSources('/b.jpg')
    expect(pictureUrlForWidth({ url: src, width: 300 })).toBe(src)
    expect(pictureUrlForWidth({ url: src, width: 1824 })).toBe(`${src}?w=1920`)
  })

  it('replaces the width an address already asks for', () => {
    const url = itemPicture(ITEM_IMAGE_KINDS.poster)
    expect(pictureUrlForWidth({ url: `${url}?w=342`, width: 100 })).toBe(`${url}?w=185`)
  })

  it.each([
    api.thumbnailAt({ id: 3, version: 2 }),
    api.albumCoverOptionUrl({ albumId: 7, key: 'k' }),
    'file:///data/pictures/logo.png',
    '/.netlify/images?url=%2Fapi%2Fpictures%2Fitems%2F4%2Flogo%2Fabc',
  ])('leaves a picture that comes at one width as it is: %s', (url) => {
    expect(pictureUrlForWidth({ url, width: 1920 })).toBe(url)
  })
})
