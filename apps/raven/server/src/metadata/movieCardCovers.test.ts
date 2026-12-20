import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import {
  HTTP_METHODS,
  IMAGE_SOURCES,
  ITEM_IMAGE_KINDS,
  ITEM_QUERY_PARAMS,
  LIBRARY_KINDS,
  type ItemDetails,
  type MediaItem,
  PICTURE_PATHS,
  ROUTES,
  SPLIT_HOWS,
  isDuplicates,
  isItemDetails,
  isItemImageOptions,
  isLibrary,
  isMediaItem,
  isMediaList,
  pathFor,
  pathWithQuery,
} from '@raven/core'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createApp } from '@/app'
import { MetadataService } from '@/metadata/metadataService'
import { ScoreSweep } from '@/metadata/scoreSweep'
import { ScannerService } from '@/scanner/scannerService'
import { type InjectOptions, adminCookie, injectAs, testConfig } from '@/test/app'
import { encodeClip, encodeImage, jpegSize } from '@/test/clips'
import { FAKE_JPEG, fakeTmdb } from '@/test/fakeTmdb'
import { ThumbnailService } from '@/thumbnails/thumbnailService'

// The pictures each library holding a title chose for it, as its page carries them.
type LibraryBackdrops = Pick<ItemDetails, 'libraryPictures'>

// An Edit images choice: of a poster unless `kind` says otherwise, for the split card `file` sits on.
type ChooseProps = { kind?: string; file?: number; choice: unknown }

type Injected = {
  statusCode: number
  rawPayload: Buffer
  json: () => unknown
}

type ShapeProps<T> = {
  response: Injected
  guard: (value: unknown) => value is T
}

const shape = <T>({ response, guard }: ShapeProps<T>): T => {
  const body: unknown = response.json()
  if (!guard(body)) throw new Error(`Unexpected body: ${response.rawPayload.toString()}`)
  return body
}

// A split movie's cards, each with a cover of its own, through the routes every client calls.
describe('split movie card covers', () => {
  const tmdb = fakeTmdb({
    movies: [
      { id: 603, title: 'The Matrix', released: '1999-03-31' },
      { id: 949, title: 'Heat', released: '1995-12-15' },
    ],
  })
  const state: {
    root: string
    media: string
    admin: string
    app: NestFastifyApplication | null
    library: number
  } = { root: '', media: '', admin: '', app: null, library: 0 }
  const app = (): NestFastifyApplication => {
    if (!state.app) throw new Error('app not started')
    return state.app
  }
  // A request by hand as the admin, for a route the admin lock holds back.
  const asAdmin = (options: InjectOptions) => injectAs({ app: app(), cookie: state.admin })(options)
  const settle = async () => {
    await app().get(ScannerService).whenIdle(state.library)
    await app().get(MetadataService).whenIdle()
    await app().get(ScoreSweep).whenIdle()
    await app().get(ThumbnailService).whenIdle()
  }
  const list = async (): Promise<MediaItem[]> =>
    shape({
      response: await app().inject({
        method: HTTP_METHODS.get,
        url: pathFor({ path: ROUTES.listMedia.path, params: { libraryId: state.library } }),
      }),
      guard: isMediaList,
    })
  // A file by name, whether it is listed or one of a movie's other versions.
  const byFile = async (fileName: string): Promise<MediaItem> => {
    const listed = await list()
    const versions = await Promise.all(
      listed.flatMap((item) =>
        item.item
          ? [
              app()
                .inject({
                  method: HTTP_METHODS.get,
                  url: pathFor({ path: ROUTES.getItem.path, params: { id: item.item.id } }),
                })
                .then((response) => shape({ response, guard: isItemDetails }).versions),
            ]
          : [],
      ),
    )
    const found = [...listed, ...versions.flat()].find((item) => item.fileName === fileName)
    if (!found) throw new Error(`No ${fileName}`)
    return found
  }
  const rescan = async () => {
    await asAdmin({
      method: HTTP_METHODS.post,
      url: pathFor({ path: ROUTES.scanLibrary.path, params: { id: state.library } }),
    })
    await settle()
  }

  beforeAll(async () => {
    state.root = await mkdtemp(join(tmpdir(), 'raven-card-covers-'))
    state.media = join(state.root, 'Movies')
    const matrix = join(state.media, 'The Matrix (1999)')
    await Promise.all([
      encodeClip({ path: join(matrix, 'The Matrix (1999) Bluray-1080p.mp4'), seconds: 2 }),
      encodeClip({
        path: join(matrix, 'The Matrix (1999) Remux-2160p.mp4'),
        seconds: 2,
        size: '640x360',
      }),
      encodeImage({ path: join(matrix, 'poster.jpg'), size: '600x900' }),
      encodeClip({ path: join(state.media, 'Heat (1995) {tmdb-949}', 'Heat.mp4'), seconds: 1 }),
    ])
    state.app = await createApp({
      config: {
        ...testConfig({ dataDir: join(state.root, 'data'), mediaDir: state.root }),
        tmdbApiToken: 'test-token',
      },
      quiet: true,
      outboundFetch: tmdb.fetch,
    })
    await state.app.init()
    await state.app.getHttpAdapter().getInstance().ready()
    state.admin = await adminCookie(state.app)
    const created = shape({
      response: await asAdmin({
        method: HTTP_METHODS.post,
        url: ROUTES.createLibrary.path,
        payload: { name: 'Films', paths: [state.media], settings: { kind: LIBRARY_KINDS.movies } },
      }),
      guard: isLibrary,
    })
    state.library = created.id
    await settle()
  })

  afterAll(async () => {
    await state.app?.close()
    await rm(state.root, { recursive: true, force: true })
  })

  it('gives each card of a split movie its own cover, kept through a refresh and gone once joined', async () => {
    const folder = join(state.media, 'The Matrix (1999)')
    const besideBluray = join(folder, 'The Matrix (1999) Bluray-1080p-poster.jpg')
    await encodeImage({ path: besideBluray, size: '300x450' })
    const [bluray, remux, heat] = await Promise.all(
      ['The Matrix (1999) Bluray-1080p.mp4', 'The Matrix (1999) Remux-2160p.mp4', 'Heat.mp4'].map(
        byFile,
      ),
    )
    const id = remux?.item?.id ?? -1
    const titles = remux?.item?.posterVersion ?? null
    // The posters the library's two cards of the movie show, by file.
    const covers = async () => {
      const listed = (await list()).filter((item) => item.item?.id === id)
      return {
        bluray: listed.find((item) => item.id === bluray?.id)?.item?.posterVersion ?? null,
        remux: listed.find((item) => item.id === remux?.id)?.item?.posterVersion ?? null,
      }
    }
    const imagesUrl = (file: number | undefined) =>
      pathWithQuery({
        path: pathFor({ path: ROUTES.getItemImages.path, params: { id } }),
        query: ROUTES.getItemImages.query.encode({ libraryId: state.library, file }),
      })
    const posterUrl = (version: string | null) =>
      pathFor({
        path: PICTURE_PATHS.item,
        params: { id, kind: ITEM_IMAGE_KINDS.poster, version: version ?? '' },
      })
    const refresh = () =>
      asAdmin({
        method: HTTP_METHODS.post,
        url: pathFor({ path: ROUTES.refreshItem.path, params: { id } }),
      })
    const optionsFor = async (file: number | undefined) =>
      shape({
        response: await asAdmin({ method: HTTP_METHODS.get, url: imagesUrl(file) }),
        guard: isItemImageOptions,
      }).poster.map((option) => [option.source, option.ref, option.current])
    const choose = ({ kind = ITEM_IMAGE_KINDS.poster, file, choice }: ChooseProps) =>
      asAdmin({
        method: HTTP_METHODS.put,
        url: pathFor({ path: ROUTES.chooseItemImage.path, params: { id, kind } }),
        payload: { libraryId: state.library, file, choice },
      })

    const split = shape({
      response: await asAdmin({
        method: HTTP_METHODS.post,
        url: pathFor({
          path: ROUTES.splitDuplicate.path,
          params: { libraryId: state.library },
        }),
        payload: { mediaId: remux?.id, how: SPLIT_HOWS.apart },
      }),
      guard: isDuplicates,
    })
    // The poster named for the Bluray file is that card's from the moment it is split.
    const cards = split.find((movie) => movie.itemId === id)?.cards ?? []
    expect(cards.map((card) => card.entry.poster?.posterVersion ?? null)).toEqual(
      cards.map((card) => (card.entry.media.id === remux?.id ? titles : expect.any(String))),
    )
    const first = await covers()
    expect(first.remux).toBe(titles)
    expect(first.bluray).not.toBe(titles)
    const own = await app().inject({ method: HTTP_METHODS.get, url: posterUrl(first.bluray) })
    expect(own.statusCode).toBe(200)
    expect(jpegSize(own.rawPayload).width).toBe(300)
    const preview = await app().inject({
      method: HTTP_METHODS.get,
      url: pathWithQuery({
        path: pathFor({
          path: ROUTES.localItemImage.path,
          params: { id, kind: ITEM_IMAGE_KINDS.poster },
        }),
        query: { [ITEM_QUERY_PARAMS.file]: String(bluray?.id) },
      }),
    })
    expect(jpegSize(preview.rawPayload).width).toBe(300)
    // A file's own page and player carry its card's cover too.
    expect(
      shape({
        response: await app().inject({
          method: HTTP_METHODS.get,
          url: pathFor({ path: ROUTES.getMedia.path, params: { id: bluray?.id ?? -1 } }),
        }),
        guard: isMediaItem,
      }).item?.posterVersion,
    ).toBe(first.bluray)

    // Edit images for a card offers the poster beside its own files; the title's stay as they were.
    expect(await optionsFor(bluray?.id)).toEqual([
      [IMAGE_SOURCES.local, besideBluray, true],
      [IMAGE_SOURCES.tmdb, '/poster603.jpg', false],
      [IMAGE_SOURCES.tmdb, '/alt603.jpg', false],
    ])
    expect((await optionsFor(remux?.id))[0]).toEqual([
      IMAGE_SOURCES.local,
      join(folder, 'poster.jpg'),
      true,
    ])
    expect((await optionsFor(undefined))[0]).toEqual([
      IMAGE_SOURCES.local,
      join(folder, 'poster.jpg'),
      true,
    ])

    const chosen = shape({
      response: await choose({
        file: remux?.id,
        choice: { source: IMAGE_SOURCES.tmdb, ref: '/alt603.jpg' },
      }),
      guard: isItemDetails,
    })
    // The title's own picture in the library is untouched: only that card shows the choice.
    expect(
      (chosen.libraryPictures ?? []).find((pictures) => pictures.libraryId === state.library)
        ?.posterVersion ?? null,
    ).toBe(titles)
    const second = await covers()
    expect(second.remux).not.toBe(titles)
    expect(second.remux).not.toBe(second.bluray)
    expect(second.bluray).toBe(first.bluray)
    expect((await optionsFor(remux?.id)).filter(([, , current]) => current)).toEqual([
      [IMAGE_SOURCES.tmdb, '/alt603.jpg', true],
    ])
    const picked = await app().inject({
      method: HTTP_METHODS.get,
      url: posterUrl(second.remux),
    })
    expect(picked.rawPayload.equals(FAKE_JPEG)).toBe(true)

    // A refresh reads TMDB and the folders again, and each cut still shows its own cover.
    await refresh()
    expect(await covers()).toEqual(second)
    // The refresh fetched every picture TMDB offers the movie, the ones no card shows among them.
    await vi.waitFor(() =>
      expect(tmdb.state.calls).toEqual(
        expect.arrayContaining(
          ['/alt603.jpg', '/scene603.jpg'].map((path) => expect.stringContaining(path)),
        ),
      ),
    )
    await rescan()
    expect(await covers()).toEqual(second)

    // A chosen cover beats the one beside the files, and the default gives that one back.
    await choose({ file: bluray?.id, choice: { source: IMAGE_SOURCES.tmdb, ref: '/alt603.jpg' } })
    expect((await covers()).bluray).toBe(second.remux)
    await choose({ file: bluray?.id, choice: { source: IMAGE_SOURCES.local } })
    expect((await covers()).bluray).toBe(first.bluray)
    await choose({ file: remux?.id, choice: { source: IMAGE_SOURCES.local } })
    expect((await covers()).remux).toBe(titles)

    // Only a poster is a card's own: a backdrop chosen from a card is the title's in that library.
    const backdrops = (details: LibraryBackdrops) =>
      details.libraryPictures?.[0]?.backdropVersion ?? null
    const scene = shape({
      response: await choose({
        kind: ITEM_IMAGE_KINDS.backdrop,
        file: bluray?.id,
        choice: { source: IMAGE_SOURCES.tmdb, ref: '/scene603.jpg' },
      }),
      guard: isItemDetails,
    })
    expect(backdrops(scene)).not.toBe(backdrops(chosen))
    await choose({
      kind: ITEM_IMAGE_KINDS.backdrop,
      file: bluray?.id,
      choice: { source: IMAGE_SOURCES.local },
    })

    // A file of another title names no card of this one.
    expect(
      (await choose({ file: heat?.id, choice: { source: IMAGE_SOURCES.local } })).statusCode,
    ).toBe(400)
    expect((await asAdmin({ method: HTTP_METHODS.get, url: imagesUrl(heat?.id) })).statusCode).toBe(
      400,
    )

    // Put back together, the one card shows the title's poster and the cards' covers are gone.
    await choose({ file: remux?.id, choice: { source: IMAGE_SOURCES.tmdb, ref: '/alt603.jpg' } })
    const joined = shape({
      response: await asAdmin({
        method: HTTP_METHODS.post,
        url: pathFor({ path: ROUTES.joinSplit.path, params: { libraryId: state.library } }),
        payload: { itemId: id },
      }),
      guard: isDuplicates,
    })
    expect(
      joined
        .find((movie) => movie.itemId === id)
        ?.cards.map((card) => card.entry.poster?.posterVersion),
    ).toEqual([titles])
    expect(await covers()).toEqual({ bluray: null, remux: titles })
    expect(
      (await app().inject({ method: HTTP_METHODS.get, url: posterUrl(second.remux) })).statusCode,
    ).toBe(404)
    // A file back on its movie's own card chooses the title's poster, as before.
    expect((await optionsFor(bluray?.id))[0]).toEqual([
      IMAGE_SOURCES.local,
      join(folder, 'poster.jpg'),
      true,
    ])
  })
})
