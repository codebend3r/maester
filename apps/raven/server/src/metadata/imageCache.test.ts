import { mkdtemp, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DEFAULT_PLAYBACK_SETTINGS, ITEM_IMAGE_KINDS, POSTER_WIDTHS } from '@raven/core'
import { HEADERS, CONTENT_TYPES } from '@shared/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readServerConfig } from '@/config'
import { ScanControl } from '@/scanner/scanControl'
import { FfmpegService } from '@/ffmpeg/ffmpegService'
import { ImageCache } from '@/metadata/imageCache'
import { ARCHIVE_EXTENSIONS } from '@/music/coverArtArchive'
import { encodeImage, jpegSize } from '@/test/clips'
import { FAKE_JPEG } from '@/test/fakeTmdb'

// ffmpeg as the cache runs it, counting the most scales that ran at once.
class CountingFfmpeg extends FfmpegService {
  running = 0
  most = 0
  ran = 0

  override async exec(run: Parameters<FfmpegService['exec']>[0]): Promise<void> {
    this.ran += 1
    this.running += 1
    this.most = Math.max(this.most, this.running)
    try {
      await super.exec(run)
    } finally {
      this.running -= 1
    }
  }
}

const exists = (path: string): Promise<boolean> =>
  stat(path).then(
    () => true,
    () => false,
  )

describe('the image cache', () => {
  const state: {
    root: string
    calls: string[]
    cache: ImageCache | null
    ffmpeg: CountingFfmpeg | null
  } = {
    root: '',
    calls: [],
    cache: null,
    ffmpeg: null,
  }
  const cache = (): ImageCache => {
    if (!state.cache) throw new Error('cache not made')
    return state.cache
  }
  const widthOf = async (path: string | null): Promise<number> =>
    jpegSize(await readFile(path ?? '')).width

  beforeAll(async () => {
    state.root = await mkdtemp(join(tmpdir(), 'raven-images-'))
    const config = { ...readServerConfig({}), dataDir: join(state.root, 'data') }
    state.ffmpeg = new CountingFfmpeg(
      config,
      { playback: () => DEFAULT_PLAYBACK_SETTINGS },
      new ScanControl(),
    )
    state.cache = new ImageCache(
      config,
      async ({ url }) => {
        state.calls.push(url)
        return new Response(FAKE_JPEG, {
          headers: { [HEADERS.contentType]: CONTENT_TYPES.jpeg },
        })
      },
      state.ffmpeg,
    )
  })

  afterAll(async () => {
    if (state.cache) await state.cache.onModuleDestroy()
    await rm(state.root, { recursive: true, force: true })
  })

  it('rejects cover-art path traversal before fetching or touching a cache file', async () => {
    const calls = state.calls.length
    const ids = ['../../outside', '..\\outside', '/absolute', 'not-a-release-id']
    expect(await Promise.all(ids.map((id) => cache().coverArt(id)))).toEqual(ids.map(() => null))
    expect(state.calls).toHaveLength(calls)
  })

  it('fetches cover art for a valid MusicBrainz release id', async () => {
    const mbid = '12345678-1234-1234-1234-123456789abc'
    expect(await cache().coverArt(mbid)).toBe(
      join(state.root, 'data', 'images', 'cover-art', `${mbid}.jpg`),
    )
    expect(state.calls).toContain(`https://coverartarchive.org/release/${mbid}/front-500`)
  })

  it('fetches the cover of a release group when asked for one', async () => {
    const mbid = '87654321-4321-4321-4321-cba987654321'
    expect(await cache().releaseGroupCoverArt(mbid)).toBe(
      join(state.root, 'data', 'images', 'cover-art', `${mbid}.jpg`),
    )
    expect(state.calls).toContain(`https://coverartarchive.org/release-group/${mbid}/front-500`)
    expect(await cache().releaseGroupCoverArt('../../outside')).toBeNull()
  })

  it('fetches a TMDB poster at the width asked for, once for each width', async () => {
    const first = await Promise.all(
      POSTER_WIDTHS.map((width) => cache().tmdb({ path: '/heat.jpg', width })),
    )
    expect(new Set(first).size).toBe(3)
    const again = await Promise.all(
      POSTER_WIDTHS.map((width) => cache().tmdb({ path: '/heat.jpg', width })),
    )
    expect(again).toEqual(first)
    expect(state.calls.filter((url) => url.endsWith('/heat.jpg')).toSorted()).toEqual([
      'https://image.tmdb.org/t/p/w185/heat.jpg',
      'https://image.tmdb.org/t/p/w342/heat.jpg',
      'https://image.tmdb.org/t/p/w500/heat.jpg',
    ])
  })

  it('scales a picture beside the media to each width once, and never wider than it is', async () => {
    const source = join(state.root, 'Heat (1995)', 'poster.jpg')
    await encodeImage({ path: source, size: '400x600' })
    const at = (width: 185 | 342 | 500) =>
      cache().local({ itemId: 7, kind: 'poster', source, width })
    const [narrow, middle, own] = await Promise.all([at(185), at(342), at(500)])
    expect(await widthOf(narrow)).toBe(185)
    expect(await widthOf(middle)).toBe(342)
    expect(await widthOf(own)).toBe(400)
    expect(await at(185)).toBe(narrow)
  })

  it('keeps a title’s poster and each split card’s own side by side, none clearing another’s scales', async () => {
    const [title, theatrical, extended] = await Promise.all(
      ['poster.jpg', 'Alien (1979)-poster.jpg', 'Alien Extended (1979)-poster.jpg'].map(
        async (name) => {
          const source = join(state.root, 'Alien (1979)', name)
          await encodeImage({ path: source, size: '400x600' })
          return source
        },
      ),
    )
    const own = await cache().local({
      itemId: 11,
      kind: ITEM_IMAGE_KINDS.poster,
      source: title ?? '',
      width: 185,
    })
    const first = await cache().card({
      itemId: 11,
      kind: ITEM_IMAGE_KINDS.poster,
      source: theatrical ?? '',
      width: 185,
    })
    const second = await cache().card({
      itemId: 11,
      kind: ITEM_IMAGE_KINDS.poster,
      source: extended ?? '',
      width: 185,
    })
    expect(new Set([own, first, second]).size).toBe(3)
    expect(await Promise.all([own, first, second].map((path) => exists(path ?? '')))).toEqual([
      true,
      true,
      true,
    ])
    // Each is the item's, so the sweep keeps it while the item is kept and drops it after.
    await cache().sweep({
      tmdbPaths: new Set(),
      itemIds: new Set([11]),
      albumIds: new Set(),
      coverArtIds: new Set(),
    })
    expect(await exists(second ?? '')).toBe(true)
    await cache().sweep({
      tmdbPaths: new Set(),
      itemIds: new Set(),
      albumIds: new Set(),
      coverArtIds: new Set(),
    })
    expect(await Promise.all([own, first, second].map((path) => exists(path ?? '')))).toEqual([
      false,
      false,
      false,
    ])
  })

  it('scales at most two pictures beside the media at once, however many are asked for', async () => {
    const sources = await Promise.all(
      ['Collateral (2004)', 'Miami Vice (2006)', 'Manhunter (1986)'].map(async (folder, index) => {
        const source = join(state.root, folder, 'poster.jpg')
        await encodeImage({ path: source, size: '400x600' })
        return { source, itemId: 20 + index }
      }),
    )
    const ffmpeg = state.ffmpeg
    if (!ffmpeg) throw new Error('ffmpeg not made')
    ffmpeg.most = 0
    const made = await Promise.all(
      sources.flatMap(({ source, itemId }) =>
        POSTER_WIDTHS.map((width) => cache().local({ itemId, kind: 'poster', source, width })),
      ),
    )
    expect(made.filter((path) => path != null)).toHaveLength(9)
    expect(ffmpeg.most).toBe(2)
  })

  it('makes every width of a picture beside the media again once it changes', async () => {
    const source = join(state.root, 'Ronin (1998)', 'poster.jpg')
    await encodeImage({ path: source, size: '400x600' })
    const at = (width: 185 | 342) => cache().local({ itemId: 8, kind: 'poster', source, width })
    const before = await Promise.all([at(185), at(342)])
    const later = new Date(Date.now() + 60_000)
    await utimes(source, later, later)
    const after = await at(185)
    expect(after).not.toBe(before[0])
    expect(await Promise.all(before.map((path) => exists(path ?? '')))).toEqual([false, false])
    expect(await widthOf(await at(342))).toBe(342)
  })

  it('serves what a raven before widths cached, and replaces its local scales', async () => {
    const images = join(state.root, 'data', 'images')
    await writeFile(join(images, 'tmdb', 'w500', 'cached.jpg'), FAKE_JPEG)
    expect(await cache().tmdb({ path: '/cached.jpg', width: 500 })).toBe(
      join(images, 'tmdb', 'w500', 'cached.jpg'),
    )
    expect(state.calls.some((url) => url.endsWith('/cached.jpg'))).toBe(false)

    const source = join(state.root, 'Thief (1981)', 'poster.jpg')
    await encodeImage({ path: source, size: '400x600' })
    const old = join(images, 'local', `9-poster-${Math.round((await stat(source)).mtimeMs)}.jpg`)
    await writeFile(old, FAKE_JPEG)
    expect(
      await widthOf(await cache().local({ itemId: 9, kind: 'poster', source, width: 500 })),
    ).toBe(400)
    expect(await exists(old)).toBe(false)
  })

  it('keeps the scales a raven made before names carried the source, without scaling again', async () => {
    const images = join(state.root, 'data', 'images')
    const source = join(state.root, 'Sicario (2015)', 'poster.jpg')
    await encodeImage({ path: source, size: '400x600' })
    const old = join(
      images,
      'local',
      `10-poster-${Math.round((await stat(source)).mtimeMs)}-185.jpg`,
    )
    await writeFile(old, FAKE_JPEG)
    const ffmpeg = state.ffmpeg
    if (!ffmpeg) throw new Error('ffmpeg not made')
    const ran = ffmpeg.ran
    const made = await cache().local({ itemId: 10, kind: 'poster', source, width: 185 })
    expect(made).not.toBe(old)
    expect(await readFile(made ?? '')).toEqual(FAKE_JPEG)
    expect(await exists(old)).toBe(false)
    expect(ffmpeg.ran).toBe(ran)
    expect(await cache().local({ itemId: 10, kind: 'poster', source, width: 185 })).toBe(made)
  })

  it('waits for running and queued picture work before shutdown', async () => {
    const source = join(state.root, 'The Insider (1999)', 'poster.jpg')
    await encodeImage({ path: source, size: '400x600' })
    const completed: Array<string | null> = []
    const pending = POSTER_WIDTHS.flatMap((width) => [
      cache().local({ itemId: 10, kind: 'poster', source, width }),
      cache().tmdb({ path: '/shutdown-poster.jpg', width }),
      cache().tmdb({ path: '/shutdown-backdrop.jpg', width }),
    ]).map(async (work) => {
      completed.push(await work)
    })

    try {
      await cache().onModuleDestroy()
      expect(completed).toHaveLength(9)
      expect(completed.every((path) => path != null)).toBe(true)
    } finally {
      await Promise.all(pending)
    }
  })

  it('sweeps the TMDB pictures nothing shows any more, at every width', async () => {
    const kept = await Promise.all(
      POSTER_WIDTHS.map((width) => cache().tmdb({ path: '/kept.jpg', width })),
    )
    const gone = await Promise.all(
      POSTER_WIDTHS.map((width) => cache().tmdb({ path: '/gone.jpg', width })),
    )
    await cache().sweep({
      tmdbPaths: new Set(['/kept.jpg']),
      itemIds: new Set([7, 8]),
      albumIds: new Set(),
      coverArtIds: new Set(),
    })
    expect(await Promise.all(kept.map((path) => exists(path ?? '')))).toEqual([true, true, true])
    expect(await Promise.all(gone.map((path) => exists(path ?? '')))).toEqual([false, false, false])
  })

  it('keeps an archive picture as uploaded and at 500 pixels under its release and file id, asked for naming Raven', async () => {
    const release = 'abcdefab-1234-4234-8234-abcdefabcdef'
    const dir = join(state.root, 'data', 'images', 'cover-art')
    const image = { release, id: '829521842', extension: ARCHIVE_EXTENSIONS.png } as const
    expect(await cache().coverArtImage({ image })).toBe(join(dir, `${release}-829521842.png`))
    expect(await cache().coverArtImage({ image, isPreview: true })).toBe(
      join(dir, `${release}-829521842-500.jpg`),
    )
    expect(state.calls).toContain(`https://coverartarchive.org/release/${release}/829521842.png`)
    expect(state.calls).toContain(
      `https://coverartarchive.org/release/${release}/829521842-500.jpg`,
    )
    const calls = state.calls.length
    expect(await cache().coverArtImage({ image })).toBe(join(dir, `${release}-829521842.png`))
    expect(
      await cache().coverArtImage({ image: { ...image, release: '../../outside' } }),
    ).toBeNull()
    expect(state.calls).toHaveLength(calls)

    // The sweep keeps the picture an album wears, by its release and file id, and drops the one only shown as an option.
    await cache().sweep({
      tmdbPaths: new Set(),
      itemIds: new Set(),
      albumIds: new Set(),
      coverArtIds: new Set([`${release}-829521842`]),
    })
    expect(await exists(join(dir, `${release}-829521842.png`))).toBe(true)
    expect(await exists(join(dir, `${release}-829521842-500.jpg`))).toBe(false)
  })

  it("scales an album's cover up to its large width, and an option beside the cover worn, which only the sweep removes", async () => {
    const worn = join(state.root, 'Blur', 'cover.jpg')
    const option = join(state.root, 'Blur', 'front.jpg')
    await encodeImage({ path: worn, size: '1600x1600' })
    await encodeImage({ path: option, size: '800x800' })
    const large = await cache().album({ albumId: 5, source: worn, width: 1000 })
    expect(await widthOf(large)).toBe(1000)
    const shown = await cache().album({ albumId: 5, source: option, width: 500, isPreview: true })
    expect(await widthOf(shown)).toBe(500)
    expect(shown).toContain(`${join('albums', '5-option-')}`)
    // Neither displaced the other.
    expect(await exists(large ?? '')).toBe(true)
    expect(await cache().album({ albumId: 5, source: worn, width: 1000 })).toBe(large)
    await cache().sweep({
      tmdbPaths: new Set(),
      itemIds: new Set(),
      albumIds: new Set([5]),
      coverArtIds: new Set(),
    })
    expect(await exists(large ?? '')).toBe(true)
    expect(await exists(shown ?? '')).toBe(false)
  })
})
