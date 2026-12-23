import { describe, expect, it } from 'bun:test'
import { createApiClient } from '@/apiClient'
import {
  ALBUM_COVER_KINDS,
  ALBUM_COVER_LARGE_WIDTH,
  CDN_ALBUM_COVER_WIDTHS,
  HTTP_METHODS,
  IMAGE_SOURCES,
  ITEM_IMAGE_KINDS,
  POSTER_OWN_WIDTH,
  albumCoverWidthFrom,
  itemImageWidthFrom,
} from '@/contract'
import { clientReturning, respond } from '@/test/apiClientFakes'
import { itemDetails } from '@/test/fixtures'

describe("one split card's poster", () => {
  it('asks for and chooses one split card’s poster by a file on it', async () => {
    const options = { poster: [], backdrop: [], logo: [] }
    const { client, calls } = clientReturning(respond({ body: options }))
    await client.getItemImages({ id: 9, libraryId: 2, file: 31 })
    expect(calls[0]?.url ?? null).toBe('http://nas:8484/api/items/9/images?library=2&file=31')

    const chosen = clientReturning(respond({ body: itemDetails() }))
    await chosen.client.chooseItemImage({
      id: 9,
      kind: ITEM_IMAGE_KINDS.poster,
      libraryId: 2,
      file: 31,
      choice: { source: IMAGE_SOURCES.tmdb, ref: '/cut.jpg' },
    })
    expect(chosen.calls[0]).toMatchObject({
      url: 'http://nas:8484/api/items/9/images/poster',
      init: {
        method: HTTP_METHODS.put,
        body: '{"libraryId":2,"file":31,"choice":{"source":"tmdb","ref":"/cut.jpg"}}',
      },
    })
    expect(
      client.imageOptionUrl({
        id: 9,
        kind: ITEM_IMAGE_KINDS.poster,
        file: 31,
        option: {
          source: IMAGE_SOURCES.local,
          ref: '/m/cut-poster.jpg',
          width: null,
          height: null,
          language: null,
          current: true,
        },
      }),
    ).toBe('http://nas:8484/api/items/9/images/poster/local?file=31')
  })
})

describe("an album's covers", () => {
  it("builds an album's cover addresses: its own, the large one, each width, and an owner's options", () => {
    const { client } = clientReturning(respond({}))
    const path = 'http://nas:8484/api/pictures/albums/7/v1'
    const cover = { albumId: 7, coverVersion: 'v1' }
    expect(client.albumCoverUrl(cover)).toBe(path)
    expect(client.albumCoverUrl({ ...cover, isLarge: true })).toBe(
      `${path}?w=${ALBUM_COVER_LARGE_WIDTH}`,
    )
    expect(client.albumCoverUrl({ albumId: 7, coverVersion: null, isLarge: true })).toBeNull()
    expect(client.albumCoverSrcSet(cover)).toBe(
      [`${path}?w=185 185w`, `${path}?w=342 342w`, `${path} 500w`].join(', '),
    )
    expect(client.albumCoverSrcSet({ ...cover, isLarge: true })).toBe(
      [
        `${path}?w=185 185w`,
        `${path}?w=342 342w`,
        `${path} 500w`,
        `${path}?w=${ALBUM_COVER_LARGE_WIDTH} ${ALBUM_COVER_LARGE_WIDTH}w`,
      ].join(', '),
    )
    expect(client.albumCoverSrcSet({ albumId: 7, coverVersion: null })).toBeNull()
    expect(client.albumCoverOptionUrl({ albumId: 7, key: 'abc123' })).toBe(
      'http://nas:8484/api/pictures/albums/7/covers/abc123',
    )
  })

  it("lists an album's cover options, sets one or the automatic pick, and starts a rematch of covers", async () => {
    const covers = {
      options: [
        { key: 'a', kind: ALBUM_COVER_KINDS.folder, width: 600, height: 600, isClean: true },
        {
          key: 'b',
          kind: ALBUM_COVER_KINDS.otherRelease,
          width: null,
          height: null,
          isClean: false,
        },
      ],
      current: 'a',
      best: null,
      isChosen: true,
    }
    const listed = clientReturning(respond({ body: covers }))
    expect(await listed.client.listAlbumCovers(7)).toEqual(covers)
    expect(listed.calls[0]?.url).toBe('http://nas:8484/api/albums/7/covers')
    const unknown = clientReturning(
      respond({
        body: { ...covers, options: [{ ...covers.options[0], kind: ITEM_IMAGE_KINDS.poster }] },
      }),
    )
    await expect(unknown.client.listAlbumCovers(7)).rejects.toMatchObject({ status: 502 })

    const set = clientReturning(respond({ status: 404, body: { message: 'No cover' } }))
    await expect(set.client.setAlbumCover({ albumId: 7, key: null })).rejects.toMatchObject({
      status: 404,
    })
    expect(set.calls[0]?.url).toBe('http://nas:8484/api/albums/7/cover')
    expect(set.calls[0]?.init).toMatchObject({ method: HTTP_METHODS.put, body: '{"key":null}' })

    const started = clientReturning(respond({ body: { albums: 12 } }))
    expect(await started.client.rematchAlbumCovers(3)).toEqual({ albums: 12 })
    expect(started.calls[0]?.url).toBe('http://nas:8484/api/libraries/3/albums/rematch-covers')
    expect(started.calls[0]?.init).toMatchObject({ method: HTTP_METHODS.post })
  })

  it('reads the width an album cover is asked at, and no other', () => {
    expect(['185', '342', '500', '1000', '1200', 1000, undefined].map(albumCoverWidthFrom)).toEqual(
      [185, 342, 500, 1000, null, null, null],
    )
  })

  it("lists a large album cover through an image CDN at finer widths up to its large one, the poster's own at its own URL", () => {
    const client = createApiClient({
      fetch: async () => respond({}),
      pictureCdn: '/.netlify/images',
    })
    type AtProps = { path: string; width?: number }
    const at = ({ path, width }: AtProps): string =>
      `/.netlify/images?url=${encodeURIComponent(path)}${width === undefined ? '' : `&w=${width}`}`
    const path = '/api/pictures/albums/7/v1'
    const large = `${path}?w=${ALBUM_COVER_LARGE_WIDTH}`
    const sourceOf = (width: number): AtProps => {
      if (width === POSTER_OWN_WIDTH) return { path }
      return { path: width > POSTER_OWN_WIDTH ? large : path, width }
    }
    expect(client.albumCoverSrcSet({ albumId: 7, coverVersion: 'v1', isLarge: true })).toBe(
      CDN_ALBUM_COVER_WIDTHS.map((width) => `${at(sourceOf(width))} ${width}w`).join(', '),
    )
    expect(client.albumCoverUrl({ albumId: 7, coverVersion: 'v1', isLarge: true })).toBe(
      at({ path: large, width: ALBUM_COVER_LARGE_WIDTH }),
    )
  })
})

describe("an item's large pictures", () => {
  const direct = createApiClient({ fetch: async () => respond({}) })
  const cdn = createApiClient({ fetch: async () => respond({}), pictureCdn: '/.netlify/images' })

  it('asks for a logo at its large width, lightly squeezed through an image CDN', () => {
    const logo = { id: 4, version: 'abc' }
    expect(direct.logoUrl(logo)).toBe('/api/pictures/items/4/logo/abc?w=1280')
    expect(cdn.logoUrl(logo)).toBe(
      `/.netlify/images?url=${encodeURIComponent('/api/pictures/items/4/logo/abc?w=1280')}&w=1280&q=90`,
    )
    expect(direct.logoUrl({ id: 4, version: null })).toBeNull()
  })

  it('lists a poster and a still up to their large widths', () => {
    expect(
      direct.itemImageSrcSet({ id: 4, kind: ITEM_IMAGE_KINDS.poster, version: 'abc' }),
    ).toEndWith(
      '/api/pictures/items/4/poster/abc 500w, /api/pictures/items/4/poster/abc?w=780 780w',
    )
    expect(direct.itemImageSrcSet({ id: 4, kind: ITEM_IMAGE_KINDS.still, version: 'abc' })).toBe(
      '/api/pictures/items/4/still/abc 300w, /api/pictures/items/4/still/abc?w=1280 1280w',
    )
    expect(cdn.itemImageSrcSet({ id: 4, kind: ITEM_IMAGE_KINDS.still, version: 'abc' })).toContain(
      `/.netlify/images?url=${encodeURIComponent('/api/pictures/items/4/still/abc?w=1280')}&w=860 860w`,
    )
    expect(
      direct.itemImageSrcSet({ id: 4, kind: ITEM_IMAGE_KINDS.still, version: null }),
    ).toBeNull()
  })

  it("reads a width only as one of its kind's few, written as the addresses write it", () => {
    const { logo, backdrop } = ITEM_IMAGE_KINDS
    expect(itemImageWidthFrom({ kind: logo, param: '1280' })).toBe(1280)
    expect(itemImageWidthFrom({ kind: backdrop, param: '1920' })).toBe(1920)
    expect(itemImageWidthFrom({ kind: logo, param: '1920' })).toBeNull()
    expect(itemImageWidthFrom({ kind: logo, param: '01280' })).toBeNull()
    expect(itemImageWidthFrom({ kind: logo, param: ['1280', '500'] })).toBeNull()
  })
})
