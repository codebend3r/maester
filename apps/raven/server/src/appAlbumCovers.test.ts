import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import {
  ALBUM_COVER_KINDS,
  ALBUM_COVER_LARGE_WIDTH,
  type AlbumCoverOption,
  type ApiClient,
  HTTP_METHODS,
  LIBRARY_KINDS,
  NOTIFICATION_TONES,
  ROUTES,
  pathFor,
} from '@raven/core'
import { HEADERS } from '@shared/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '@/app'
import { MetadataService } from '@/metadata/metadataService'
import { ARCHIVE_TYPES } from '@/music/coverArtArchive'
import { COVER_PICKS, MusicCoverStore } from '@/music/musicCoverStore'
import { ScannerService } from '@/scanner/scannerService'
import { NOT_WATCHING, adminCookie, testConfig } from '@/test/app'
import { encodeImage, encodeTrack, jpegSize } from '@/test/clips'
import { fakeMusicBrainz } from '@/test/fakeMusicBrainz'
import { apiFor } from '@/test/server'
import { ThumbnailService } from '@/thumbnails/thumbnailService'

// The release Blur's files name, two more of the same album, and the group the three belong to.
const MBIDS = {
  blur: '22222222-2222-4222-8222-000000000001',
  japan: '22222222-2222-4222-8222-000000000002',
  remaster: '22222222-2222-4222-8222-000000000003',
  group: '22222222-2222-4222-8222-0000000000aa',
} as const

// The archive's pictures by their file ids.
const IMAGES = { front: '10', stickered: '11', obi: '20', remaster: '30' } as const

// The album whose cover is asked for, and whether at its large width.
type ServedWidthProps = { id: number; isLarge?: boolean }

type SizedOption = Pick<AlbumCoverOption, 'kind' | 'width' | 'height' | 'isClean'>

const sized = ({ kind, width, height, isClean }: AlbumCoverOption): SizedOption => ({
  kind,
  width,
  height,
  isClean,
})

/**
 * A music library of three albums: Blur's, with a cover in its folder, one in its file and
 * four in the archive across three releases; a bootleg with a folder cover alone; and one
 * with no picture anywhere.
 */
describe("an album's cover, chosen by an owner or rematched", () => {
  const state: {
    root: string
    admin: string
    library: number
    app: NestFastifyApplication | null
    requests: { url: string; userAgent: string | null; range: string | null }[]
    // Called with each address the server asks another service for, before it is answered.
    onAsked: (url: string) => void
  } = { root: '', admin: '', library: 0, app: null, requests: [], onAsked: () => undefined }
  const app = (): NestFastifyApplication => {
    if (!state.app) throw new Error('app not started')
    return state.app
  }
  const api = (): ApiClient => apiFor({ app: app(), cookie: state.admin })
  const at = (...parts: string[]) => join(state.root, 'music', ...parts)
  const albumId = async (title: string): Promise<number> => {
    const albums = await api().listAlbums({ libraryId: state.library })
    const album = albums.find((each) => each.title === title)
    if (!album) throw new Error(`No album ${title}`)
    return album.id
  }
  // The width the album's cover is served at when `w` asks, or at its own width.
  const servedWidth = async ({ id, isLarge = false }: ServedWidthProps): Promise<number> => {
    const { album } = await api().getAlbum(id)
    const url = api().albumCoverUrl({ albumId: id, coverVersion: album.coverVersion, isLarge })
    const response = await app().inject({ method: HTTP_METHODS.get, url: url ?? '' })
    expect(response.statusCode).toBe(200)
    return jpegSize(response.rawPayload).width
  }
  const idle = async (): Promise<void> => {
    await app().get(ScannerService).whenIdle(state.library)
    await app().get(ThumbnailService).whenIdle()
    await app().get(MetadataService).whenIdle()
  }
  const picture = async (size: string): Promise<Buffer> => {
    const path = join(state.root, `${size}.jpg`)
    await encodeImage({ path, size })
    return readFile(path)
  }

  beforeAll(async () => {
    state.root = await mkdtemp(join(tmpdir(), 'raven-covers-'))
    const embedded = join(state.root, 'embedded.jpg')
    await encodeImage({ path: embedded, size: '300x300' })
    await encodeTrack({
      path: at('Blur', 'Blur', '02 Song 2.flac'),
      tags: {
        artist: 'Blur',
        album: 'Blur',
        title: 'Song 2',
        track: '2',
        MUSICBRAINZ_ALBUMID: MBIDS.blur,
        MUSICBRAINZ_RELEASEGROUPID: MBIDS.group,
      },
      cover: embedded,
    })
    await encodeImage({ path: at('Blur', 'Blur', 'cover.jpg'), size: '400x400' })
    await encodeTrack({ path: at('Bootlegs', 'Live 1994', 'take 1.m4a') })
    await encodeImage({ path: at('Bootlegs', 'Live 1994', 'folder.jpg'), size: '120x120' })
    await encodeTrack({ path: at('Bootlegs', 'Bare', 'take 2.m4a') })
    const shared = { title: 'Blur', artist: 'Blur', releaseGroupMbid: MBIDS.group }
    const musicBrainz = fakeMusicBrainz({
      releases: [
        {
          ...shared,
          mbid: MBIDS.blur,
          images: [
            { id: IMAGES.front, file: await picture('900x900') },
            {
              id: IMAGES.stickered,
              types: [ARCHIVE_TYPES.front, 'Sticker'],
              file: await picture('2000x2000'),
            },
          ],
        },
        {
          ...shared,
          mbid: MBIDS.japan,
          images: [{ id: IMAGES.obi, comment: 'with obi', file: await picture('1200x1200') }],
        },
        {
          ...shared,
          mbid: MBIDS.remaster,
          images: [{ id: IMAGES.remaster, file: await picture('1500x1500') }],
        },
      ],
    })
    state.requests = musicBrainz.requests
    state.app = await createApp({
      config: testConfig({ dataDir: join(state.root, 'data'), mediaDir: state.root }),
      outboundFetch: (request) => {
        state.onAsked(request.url)
        return musicBrainz.fetch(request)
      },
      quiet: true,
      watch: NOT_WATCHING,
    })
    await state.app.init()
    state.admin = await adminCookie(state.app)
    const library = await api().createLibrary({
      name: 'Music',
      paths: [at()],
      settings: { kind: LIBRARY_KINDS.music },
    })
    state.library = library.id
    await idle()
  })

  afterAll(async () => {
    await state.app?.close()
    await rm(state.root, { recursive: true, force: true, maxRetries: 5 })
  })

  it('lists every cover an album could wear with its size, the one worn and the best clean one', async () => {
    const id = await albumId('Blur')
    const covers = await api().listAlbumCovers(id)
    expect(covers.options.map(sized)).toEqual([
      { kind: ALBUM_COVER_KINDS.folder, width: 400, height: 400, isClean: true },
      { kind: ALBUM_COVER_KINDS.embedded, width: 300, height: 300, isClean: true },
      { kind: ALBUM_COVER_KINDS.release, width: 900, height: 900, isClean: true },
      { kind: ALBUM_COVER_KINDS.release, width: 2000, height: 2000, isClean: false },
      { kind: ALBUM_COVER_KINDS.otherRelease, width: 1200, height: 1200, isClean: false },
      { kind: ALBUM_COVER_KINDS.otherRelease, width: 1500, height: 1500, isClean: true },
    ])
    // The scan gave it the folder's picture; the biggest clean one is the remaster's.
    expect(covers.current).toBe(covers.options[0]?.key)
    expect(covers.best).toBe(covers.options[5]?.key)
    expect(covers.isChosen).toBe(false)
    const archive = state.requests.filter(({ url }) => url.includes('coverartarchive.org'))
    expect(archive.length).toBeGreaterThan(0)
    expect(archive.every(({ userAgent }) => userAgent?.startsWith('raven/'))).toBe(true)
    // Each picture is measured by the bytes it opens with, once: a second listing asks for none.
    const measured = archive.filter(({ range }) => range !== null)
    expect(measured.map(({ url }) => url).toSorted()).toEqual(
      [
        `https://coverartarchive.org/release/${MBIDS.blur}/${IMAGES.front}.jpg`,
        `https://coverartarchive.org/release/${MBIDS.blur}/${IMAGES.stickered}.jpg`,
        `https://coverartarchive.org/release/${MBIDS.japan}/${IMAGES.obi}.jpg`,
        `https://coverartarchive.org/release/${MBIDS.remaster}/${IMAGES.remaster}.jpg`,
      ].toSorted(),
    )
    await api().listAlbumCovers(id)
    expect(state.requests.filter(({ range }) => range !== null)).toHaveLength(measured.length)
  })

  it("serves each option's picture by its key, and nothing for a key it never listed", async () => {
    const id = await albumId('Blur')
    const { options } = await api().listAlbumCovers(id)
    const widths = await Promise.all(
      options.map(async ({ key }) => {
        const response = await app().inject({
          method: HTTP_METHODS.get,
          url: api().albumCoverOptionUrl({ albumId: id, key }),
        })
        expect(response.statusCode).toBe(200)
        return jpegSize(response.rawPayload).width
      }),
    )
    // A local picture is scaled to a poster's width at most; an archive one comes as its thumbnail, here the file itself.
    expect(widths).toEqual([400, 300, 900, 2000, 1200, 1500])
    const unknown = await app().inject({
      method: HTTP_METHODS.get,
      url: api().albumCoverOptionUrl({ albumId: id, key: 'nothing' }),
    })
    expect(unknown.statusCode).toBe(404)
    // Showing the options never displaced the cover the album wears.
    expect(await servedWidth({ id })).toBe(400)
  })

  it("wears an owner's choice, even one passed over, at up to the large width, through a rescan", async () => {
    const id = await albumId('Blur')
    const before = (await api().getAlbum(id)).album.coverVersion
    const { options } = await api().listAlbumCovers(id)
    const stickered = options[3]
    if (!stickered) throw new Error('No stickered option')
    const chosen = await api().setAlbumCover({ albumId: id, key: stickered.key })
    expect(chosen.album.coverVersion).not.toBe(before)
    expect(await servedWidth({ id, isLarge: true })).toBe(ALBUM_COVER_LARGE_WIDTH)
    expect(await servedWidth({ id })).toBe(500)
    const listed = await api().listAlbumCovers(id)
    expect(listed.current).toBe(stickered.key)
    expect(listed.isChosen).toBe(true)
    // The picture as uploaded is kept by the cache's sweep, under the release and the file's id.
    expect(
      app().get(MusicCoverStore).keptCovers().coverArtIds.has(`${MBIDS.blur}-${IMAGES.stickered}`),
    ).toBe(true)

    await api().scanLibrary(state.library)
    await idle()
    expect((await api().getAlbum(id)).album.coverVersion).toBe(chosen.album.coverVersion)
  })

  it('rematches every cover no owner chose, telling the caller the counts, and changes nothing twice', async () => {
    const blur = await albumId('Blur')
    const chosen = (await api().getAlbum(blur)).album.coverVersion
    expect(await api().rematchAlbumCovers(state.library)).toEqual({ albums: 2 })
    await app().get(MetadataService).whenIdle()
    const [finished] = await api().listNotifications()
    expect({ message: finished?.message, tone: finished?.tone }).toEqual({
      message:
        'Covers are rematched: 0 changed, 1 kept, 1 with no clean cover found. Left with a cover chosen by hand: 1 album.',
      tone: NOTIFICATION_TONES.info,
    })
    expect((await api().getAlbum(blur)).album.coverVersion).toBe(chosen)

    // Back to the automatic pick: the biggest clean cover, the remaster's, as uploaded.
    const reset = await api().setAlbumCover({ albumId: blur, key: null })
    expect(reset.album.coverVersion).not.toBe(chosen)
    expect(await servedWidth({ id: blur, isLarge: true })).toBe(ALBUM_COVER_LARGE_WIDTH)
    const listed = await api().listAlbumCovers(blur)
    expect(listed.isChosen).toBe(false)
    expect(listed.current).toBe(listed.best)
    expect(listed.options.find(({ key }) => key === listed.current)?.width).toBe(1500)

    expect(await api().rematchAlbumCovers(state.library)).toEqual({ albums: 3 })
    await app().get(MetadataService).whenIdle()
    const [again] = await api().listNotifications()
    expect(again?.message).toBe(
      'Covers are rematched: 0 changed, 2 kept, 1 with no clean cover found.',
    )
    expect((await api().getAlbum(blur)).album.coverVersion).toBe(reset.album.coverVersion)
  })

  it('holds a folder cover that is the only clean one, never enlarged, and finds none for an album with no picture', async () => {
    const live = await albumId('Live 1994')
    // The bootleg is no release, so its one clean cover is the folder's, which the rematch held.
    const covers = await api().listAlbumCovers(live)
    expect(covers.options.map(sized)).toEqual([
      { kind: ALBUM_COVER_KINDS.folder, width: 120, height: 120, isClean: true },
    ])
    expect(covers.current).toBe(covers.best)
    // A wider cover than the picture has is never made: the large address serves it as it is.
    expect(await servedWidth({ id: live, isLarge: true })).toBe(120)
    const bare = await api().listAlbumCovers(await albumId('Bare'))
    expect(bare).toEqual({ options: [], current: null, best: null, isChosen: false })
    // With nothing to pick, going back to the automatic cover leaves the album as it is.
    const kept = await api().setAlbumCover({ albumId: await albumId('Bare'), key: null })
    expect(kept.album.coverVersion).toBeNull()
  })

  it('refuses a key it did not list, a body that is no choice, an album or a library it has not', async () => {
    const id = await albumId('Blur')
    await expect(api().setAlbumCover({ albumId: id, key: 'nothing' })).rejects.toMatchObject({
      status: 404,
    })
    await expect(api().setAlbumCover({ albumId: 999_999, key: null })).rejects.toMatchObject({
      status: 404,
    })
    await expect(api().listAlbumCovers(999_999)).rejects.toMatchObject({ status: 404 })
    const malformed = await app().inject({
      method: HTTP_METHODS.put,
      url: pathFor({ path: ROUTES.setAlbumCover.path, params: { albumId: id } }),
      headers: { [HEADERS.cookie]: state.admin },
      payload: { key: 7 },
    })
    expect(malformed.statusCode).toBe(400)
    const wide = await app().inject({
      method: HTTP_METHODS.get,
      url: `${api().albumCoverUrl({ albumId: id, coverVersion: (await api().getAlbum(id)).album.coverVersion }) ?? ''}?w=2000`,
    })
    expect(wide.statusCode).toBe(400)
    const films = await api().createLibrary({
      name: 'Films',
      paths: [join(state.root, 'films')],
      settings: { kind: LIBRARY_KINDS.movies },
    })
    await expect(api().rematchAlbumCovers(films.id)).rejects.toMatchObject({ status: 400 })
  })

  it('leaves a cover an owner chose while the rematch was asking the archive', async () => {
    const id = await albumId('Blur')
    const store = app().get(MusicCoverStore)
    const { options } = await api().listAlbumCovers(id)
    const folder = options[0]
    if (!folder) throw new Error('No folder option')
    await api().setAlbumCover({ albumId: id, key: folder.key })
    const chosen = store.coverState(id)?.cover
    if (!chosen) throw new Error('No chosen cover')
    // Back on the best cover, which the rematch then finds worn and would hold as its own pick.
    await api().setAlbumCover({ albumId: id, key: null })
    state.onAsked = (url) => {
      if (!url.includes('coverartarchive.org')) return
      state.onAsked = () => undefined
      store.pickCover({ id, cover: chosen, pick: COVER_PICKS.chosen })
    }
    await api().rematchAlbumCovers(state.library)
    await app().get(MetadataService).whenIdle()
    const listed = await api().listAlbumCovers(id)
    expect(listed.isChosen).toBe(true)
    expect(listed.current).toBe(folder.key)
  })
})
