import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import {
  HERO_PICK_KINDS,
  HOME_SHELF_TYPES,
  type Hero,
  type HeroPick,
  ITEM_IMAGE_KINDS,
  type Library,
  RESOLUTIONS,
  type Resolution,
  isHero,
  isHeroCuration,
  isLibrary,
  resolutionLabel,
} from '@raven/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '@/app'
import { ItemImagesRepository } from '@/metadata/itemImagesRepository'
import { MetadataService } from '@/metadata/metadataService'
import { ScannerService } from '@/scanner/scannerService'
import { ThumbnailService } from '@/thumbnails/thumbnailService'
import { adminCookie, cookieSet, cookies, injectAs, testConfig } from '@/test/app'
import { MediaIndex } from '@/media/mediaIndex'
import { apiFor } from '@/test/server'
import { encodeClip } from '@/test/clips'
import { fakeTmdb } from '@/test/fakeTmdb'

const HERO_COUNT = 2

type ShapeProps<T> = {
  response: { rawPayload: Buffer; json: () => unknown }
  guard: (value: unknown) => value is T
}

const shape = <T>({ response, guard }: ShapeProps<T>): T => {
  const body: unknown = response.json()
  if (!guard(body)) throw new Error(`Unexpected body: ${response.rawPayload.toString()}`)
  return body
}

// The titles a hero shows, in order.
const titlesOf = (hero: Hero): string[] =>
  hero.map(
    (entry) => (entry.type === HOME_SHELF_TYPES.media ? entry.media.item?.title : null) ?? '',
  )

// A movie's file in a hero, and the resolution it is in.
type ShownFile = { id: number; quality: Resolution | null }

// The file each movie in a hero shows, by its resolution.
const filesOf = (hero: Hero): ShownFile[] =>
  hero.flatMap((entry) =>
    entry.type === HOME_SHELF_TYPES.media
      ? [{ id: entry.media.id, quality: resolutionLabel(entry.media) }]
      : [],
  )

describe('home hero', () => {
  const tmdb = fakeTmdb({
    movies: [
      { id: 603, title: 'The Matrix', released: '1999-03-31' },
      { id: 949, title: 'Heat', released: '1995-12-15' },
      { id: 680, title: 'Pulp Fiction', released: '1994-09-10' },
      { id: 861072, title: "Don't Make Me Go", released: '2022-06-13' },
      { id: 999, title: 'Vault Thing', released: '2023-05-05' },
    ],
  })
  const state: {
    root: string
    admin: string
    app: NestFastifyApplication | null
    library: number
    vault: number
  } = { root: '', admin: '', app: null, library: 0, vault: 0 }
  const app = (): NestFastifyApplication => {
    if (!state.app) throw new Error('app not started')
    return state.app
  }
  const hero = async (): Promise<Hero> =>
    shape({ response: await app().inject({ method: 'GET', url: '/api/home/hero' }), guard: isHero })
  type CurateProps = { itemIds: readonly number[]; asAdmin?: boolean }

  const picksOf = (itemIds: readonly number[]): HeroPick[] =>
    itemIds.map((id) => ({ kind: HERO_PICK_KINDS.item, id }))

  // Puts the movies `itemIds` in place of the curation, in their order.
  const curate = ({ itemIds, asAdmin = true }: CurateProps) => {
    const request = {
      method: 'PUT' as const,
      url: '/api/hero/curation',
      payload: { picks: picksOf(itemIds) },
    }
    return asAdmin ? injectAs({ app: app(), cookie: state.admin })(request) : app().inject(request)
  }
  const curation = async () =>
    shape({
      response: await injectAs({ app: app(), cookie: state.admin })({
        method: 'GET',
        url: '/api/hero/curation',
      }),
      guard: isHeroCuration,
    })
  const candidates = async (q: string) =>
    shape({
      response: await injectAs({ app: app(), cookie: state.admin })({
        method: 'GET',
        url: `/api/hero/candidates?q=${encodeURIComponent(q)}`,
      }),
      guard: isHero,
    })
  // The item ids by title, read off the library's own listing.
  const idOf = async (title: string): Promise<number> => {
    const entries = await app()
      .inject({ method: 'GET', url: `/api/libraries/${state.library}/media` })
      .then((response) => response.json())
    const found = Array.isArray(entries)
      ? entries.find((entry) => entry?.item?.title === title)?.item?.id
      : undefined
    if (typeof found !== 'number') throw new Error(`No ${title}`)
    return found
  }

  beforeAll(async () => {
    state.root = await mkdtemp(join(tmpdir(), 'raven-hero-'))
    const media = join(state.root, 'Movies')
    await Promise.all([
      encodeClip({ path: join(media, 'The Matrix (1999)', 'The Matrix (1999).mp4'), seconds: 1 }),
      encodeClip({ path: join(media, 'Heat (1995) {tmdb-949}', 'Heat.mp4'), seconds: 1 }),
      encodeClip({
        path: join(media, 'Pulp Fiction (1994)', 'Pulp Fiction (1994).mp4'),
        seconds: 1,
      }),
      // Pulp Fiction a second time, in 1080p beside the small one.
      encodeClip({
        path: join(media, 'Pulp Fiction (1994)', 'Pulp Fiction (1994) - 1080p.mp4'),
        seconds: 1,
        size: '1920x1080',
      }),
      encodeClip({
        path: join(media, 'Dont Make Me (2022)', "Don't Make Me Go (2022).mp4"),
        seconds: 1,
      }),
    ])
    await encodeClip({
      path: join(state.root, 'Vault', 'Vault Thing (2023)', 'Vault Thing (2023).mp4'),
      seconds: 30,
    })
    state.app = await createApp({
      config: {
        ...testConfig({ dataDir: join(state.root, 'data'), mediaDir: state.root }),
        tmdbApiToken: 'test-token',
        heroCount: HERO_COUNT,
        libraryPin: '3001',
      },
      quiet: true,
      outboundFetch: tmdb.fetch,
    })
    await state.app.init()
    await state.app.getHttpAdapter().getInstance().ready()
    state.admin = await adminCookie(state.app)
    const created = shape({
      response: await injectAs({ app: state.app, cookie: state.admin })({
        method: 'POST',
        url: '/api/libraries',
        payload: { name: 'Films', paths: [media], settings: { kind: 'movies' } },
      }),
      guard: isLibrary,
    })
    state.library = created.id
    const vault = shape({
      response: await injectAs({ app: state.app, cookie: state.admin })({
        method: 'POST',
        url: '/api/libraries',
        payload: {
          name: 'Vault',
          paths: [join(state.root, 'Vault')],
          settings: { kind: 'movies', locked: true },
        },
      }),
      guard: isLibrary,
    })
    state.vault = vault.id
    await state.app.get(ScannerService).whenIdle(state.vault)
    await state.app.get(ScannerService).whenIdle(state.library)
    await state.app.get(MetadataService).whenIdle()
    await state.app.get(ThumbnailService).whenIdle()
  })

  afterAll(async () => {
    await state.app?.close()
    await rm(state.root, { recursive: true, force: true })
  })

  it('shows the most recently released titles, not the last added, up to HERO_COUNT', async () => {
    expect(titlesOf(await hero())).toEqual(["Don't Make Me Go", 'The Matrix'])
  })

  it('lets only the admin read or change the curation, or search for titles to add', async () => {
    const itemId = await idOf('Heat')
    expect((await curate({ itemIds: [itemId], asAdmin: false })).statusCode).toBe(403)
    expect((await app().inject({ method: 'GET', url: '/api/hero/curation' })).statusCode).toBe(403)
    expect(
      (await app().inject({ method: 'GET', url: '/api/hero/candidates?q=heat' })).statusCode,
    ).toBe(403)
  })

  it('answers the newest releases as the lineup while nothing is curated', async () => {
    const lineup = await curation()
    expect(lineup.isCurated).toBe(false)
    expect(lineup.limit).toBe(HERO_COUNT)
    expect(titlesOf(lineup.entries)).toEqual(["Don't Make Me Go", 'The Matrix'])
  })

  it('shows exactly what the admin curated, in its order, and the newest releases once cleared', async () => {
    const heat = await idOf('Heat')
    const pulp = await idOf('Pulp Fiction')
    await curate({ itemIds: [pulp] })
    expect(titlesOf(await hero())).toEqual(['Pulp Fiction'])

    const reordered = shape({
      response: await curate({ itemIds: [heat, pulp] }),
      guard: isHeroCuration,
    })
    expect(reordered.isCurated).toBe(true)
    expect(titlesOf(reordered.entries)).toEqual(['Heat', 'Pulp Fiction'])
    expect(titlesOf(await hero())).toEqual(['Heat', 'Pulp Fiction'])

    await curate({ itemIds: [] })
    expect((await curation()).isCurated).toBe(false)
    expect(titlesOf(await hero())).toEqual(["Don't Make Me Go", 'The Matrix'])
  })

  it('keeps a repeated pick once and drops one the hero cannot lay out', async () => {
    const heat = await idOf('Heat')
    const kept = shape({
      response: await curate({ itemIds: [heat, 987654, heat] }),
      guard: isHeroCuration,
    })
    expect(titlesOf(kept.entries)).toEqual(['Heat'])
    await curate({ itemIds: [] })
  })

  it('leaves a library out of the hero, curation included, while it is not included', async () => {
    const heat = await idOf('Heat')
    const setInHero = (inHero: boolean) =>
      injectAs({ app: app(), cookie: state.admin })({
        method: 'PUT',
        url: `/api/libraries/${state.library}/hero`,
        payload: { inHero },
      })
    await curate({ itemIds: [heat] })

    expect((await setInHero(false)).statusCode).toBe(200)
    expect(await hero()).toEqual([])
    expect(await candidates('Heat')).toEqual([])

    expect((await setInHero(true)).statusCode).toBe(200)
    expect(titlesOf(await hero())).toEqual(['Heat'])
    await curate({ itemIds: [] })
  })

  it('refuses a curation past the cap', async () => {
    const ids = await Promise.all([idOf('Heat'), idOf('Pulp Fiction'), idOf('The Matrix')])
    expect((await curate({ itemIds: ids })).statusCode).toBe(409)
    expect((await curation()).isCurated).toBe(false)
  })

  it('finds titles to add by name, in the libraries the hero draws on alone', async () => {
    expect(titlesOf(await candidates('matrix'))).toEqual(['The Matrix'])
    expect(await candidates('vault')).toEqual([])
    expect(await candidates('')).toEqual([])
  })

  it('finds a movie once for each quality it is held in, and shows the one the admin picked', async () => {
    const pulp = await idOf('Pulp Fiction')
    const found = filesOf(await candidates('pulp'))
    expect(found.map(({ quality }) => quality)).toEqual([RESOLUTIONS.p1080, RESOLUTIONS.sd])
    const [best, small] = found
    if (!best || !small) throw new Error('Pulp Fiction is not held twice')
    const send = injectAs({ app: app(), cookie: state.admin })
    const pick = (mediaId: number | null) =>
      send({
        method: 'PUT',
        url: '/api/hero/curation',
        payload: { picks: [{ kind: HERO_PICK_KINDS.item, id: pulp, mediaId }] },
      })

    await pick(small.id)
    expect(filesOf(await hero())).toEqual([small])

    // A pick of no file, or of a file that is not the movie's, shows its best.
    await pick(null)
    expect(filesOf(await hero())).toEqual([best])
    await pick(987654)
    expect(filesOf(await hero())).toEqual([best])
    await curate({ itemIds: [] })
  })

  it('finds a title by its name and its year, the year anywhere in the search', async () => {
    expect(titlesOf(await candidates('matrix 1999'))).toEqual(['The Matrix'])
    expect(titlesOf(await candidates('1999 matrix'))).toEqual(['The Matrix'])
    expect(titlesOf(await candidates('the matrix (1999)'))).toEqual(['The Matrix'])
    expect(await candidates('matrix 2003')).toEqual([])
  })

  it('finds a title by its words in any order, punctuation and case aside', async () => {
    expect(titlesOf(await candidates('matrix the'))).toEqual(['The Matrix'])
    expect(titlesOf(await candidates('go DONT make'))).toEqual(["Don't Make Me Go"])
    expect(await candidates('matrix heat')).toEqual([])
  })

  describe('a locked library', () => {
    const unlockCookie = async (): Promise<string> =>
      cookieSet(
        await app().inject({
          method: 'POST',
          url: '/api/lock/unlock',
          payload: { pin: '3001' },
          headers: { cookie: state.admin },
        }),
      )
    type AsProps = { isAdmin: boolean; pin: string | null }

    /**
     * A browser by its cookies: the admin's, the PIN's, both, or neither. The PIN's alone is the
     * admin lock back on while the unlock still stands.
     */
    const as = ({ isAdmin, pin }: AsProps) => ({
      cookie: cookies(isAdmin ? state.admin : undefined, pin ?? undefined),
    })
    type SetInHeroProps = { cookie: string; inHero: boolean }

    const setInHero = ({ cookie, inHero }: SetInHeroProps) =>
      app().inject({
        method: 'PUT',
        url: `/api/libraries/${state.vault}/hero`,
        payload: { inHero },
        headers: { cookie },
      })
    type HeroForProps = { cookie: string }

    const heroFor = async (browser: HeroForProps): Promise<string[]> =>
      titlesOf(
        shape({
          response: await app().inject({ method: 'GET', url: '/api/home/hero', headers: browser }),
          guard: isHero,
        }),
      )

    it('starts out of the hero, and cannot be put in, unlocked or not', async () => {
      const library = shape({
        response: await app().inject({
          method: 'GET',
          url: `/api/libraries/${state.vault}`,
          headers: { cookie: state.admin },
        }),
        guard: isLibrary,
      })
      expect(library.settings.inHero).toBe(false)
      const pin = await unlockCookie()
      expect((await setInHero({ cookie: state.admin, inHero: true })).statusCode).toBe(423)
      expect(
        (await setInHero({ cookie: cookies(state.admin, pin), inHero: true })).statusCode,
      ).toBe(400)
    })

    it('never shows in the hero, for the admin unlocked or for anyone else', async () => {
      const pin = await unlockCookie()
      expect(await heroFor(as({ isAdmin: true, pin }))).not.toContain('Vault Thing')
      expect(await heroFor(as({ isAdmin: true, pin: null }))).not.toContain('Vault Thing')
      expect(await heroFor(as({ isAdmin: false, pin }))).not.toContain('Vault Thing')
      expect(await heroFor(as({ isAdmin: false, pin: null }))).not.toContain('Vault Thing')
    })

    it('is never in progress on home, for the admin with the PIN entered or anyone else', async () => {
      const pin = await unlockCookie()
      const [video = 0] = app().get(MediaIndex).idsForLibrary(state.vault)
      await apiFor({ app: app(), cookie: cookies(state.admin, pin) }).saveProgress({
        id: video,
        position: 10,
        audio: null,
      })
      type InProgressProps = { cookie: string }

      const inProgress = async (browser: InProgressProps): Promise<number[]> =>
        (await apiFor({ app: app(), cookie: browser.cookie }).getHome()).inProgress.map(
          ({ media }) => media.id,
        )

      expect(await inProgress(as({ isAdmin: true, pin }))).not.toContain(video)
      expect(await inProgress(as({ isAdmin: true, pin: null }))).not.toContain(video)
      expect(await inProgress(as({ isAdmin: false, pin }))).not.toContain(video)
      expect(await inProgress(as({ isAdmin: false, pin: null }))).not.toContain(video)
    })

    it('drops out of the hero, and stays out, the moment it is locked', async () => {
      const pin = await unlockCookie()
      const send = injectAs({ app: app(), cookie: cookies(state.admin, pin) })
      const paths = [join(state.root, 'Vault')]
      const lockedAs = (locked: boolean) =>
        send({
          method: 'PUT',
          url: `/api/libraries/${state.vault}`,
          payload: { name: 'Vault', paths, settings: { locked } },
        })
      await lockedAs(false)
      expect(
        (await setInHero({ cookie: cookies(state.admin, pin), inHero: true })).statusCode,
      ).toBe(200)
      expect(await heroFor(as({ isAdmin: true, pin }))).toContain('Vault Thing')

      await lockedAs(true)

      const library = shape({
        response: await send({ method: 'GET', url: `/api/libraries/${state.vault}` }),
        guard: isLibrary,
      })
      expect(library.settings).toMatchObject({ locked: true, inHero: false })
      expect(await heroFor(as({ isAdmin: true, pin }))).not.toContain('Vault Thing')
    })
  })

  describe('a movie held in the same quality by two libraries', () => {
    const FOUR_K = '4K Films'
    const found: { other: Library | null } = { other: null }
    const other = (): Library => {
      if (!found.other) throw new Error('no second library')
      return found.other
    }

    beforeAll(async () => {
      const paths = [join(state.root, FOUR_K)]
      await encodeClip({
        path: join(state.root, FOUR_K, 'Pulp Fiction (1994)', 'Pulp Fiction (1994).mp4'),
        seconds: 1,
        size: '1920x1080',
      })
      found.other = shape({
        response: await injectAs({ app: app(), cookie: state.admin })({
          method: 'POST',
          url: '/api/libraries',
          payload: { name: FOUR_K, paths, settings: { kind: 'movies' } },
        }),
        guard: isLibrary,
      })
      await app().get(ScannerService).whenIdle(other().id)
      await app().get(MetadataService).whenIdle()
    })

    // The copy picked: its file, its library or both.
    type CopyPicked = Omit<HeroPick, 'kind' | 'id'>

    const pick = async (choice: CopyPicked): Promise<Hero> => {
      const id = await idOf('Pulp Fiction')
      await injectAs({ app: app(), cookie: state.admin })({
        method: 'PUT',
        url: '/api/hero/curation',
        payload: { picks: [{ kind: HERO_PICK_KINDS.item, id, ...choice }] },
      })
      return hero()
    }

    it("offers each library's copy", async () => {
      const copies = (await candidates('pulp')).map((entry) => ({
        libraryId: entry.libraryId,
        quality: entry.type === HOME_SHELF_TYPES.media ? resolutionLabel(entry.media) : null,
      }))
      expect(copies).toHaveLength(3)
      expect(copies).toEqual(
        expect.arrayContaining([
          { libraryId: state.library, quality: RESOLUTIONS.p1080 },
          { libraryId: state.library, quality: RESOLUTIONS.sd },
          { libraryId: other().id, quality: RESOLUTIONS.p1080 },
        ]),
      )
    })

    it("shows the copy picked, in its own library's poster", async () => {
      const id = await idOf('Pulp Fiction')
      const images = app().get(ItemImagesRepository)
      const kind = ITEM_IMAGE_KINDS.poster
      images.chooseImage({ itemId: id, kind, libraryId: other().id, ref: '/four.jpg' })
      const posterIn = (libraryId: number) =>
        images.versions({ ids: [id], kind, libraryId }).get(id) ?? null
      expect(posterIn(other().id)).not.toBe(posterIn(state.library))

      const copies = await candidates('pulp')
      // The first file the search offers from a library.
      const fileIn = (libraryId: number) =>
        filesOf(copies.filter((entry) => entry.libraryId === libraryId))[0]?.id
      const shown = async (mediaId: number | undefined) =>
        (await pick({ mediaId })).map((entry) => ({
          libraryId: entry.libraryId,
          poster:
            entry.type === HOME_SHELF_TYPES.media
              ? (entry.media.item?.posterVersion ?? null)
              : null,
        }))
      expect(await shown(fileIn(other().id))).toEqual([
        { libraryId: other().id, poster: posterIn(other().id) },
      ])
      expect(await shown(fileIn(state.library))).toEqual([
        { libraryId: state.library, poster: posterIn(state.library) },
      ])
    })

    it('stays in the library picked once the file picked is gone', async () => {
      const [entry] = await pick({ mediaId: 987654, libraryId: other().id })
      expect(entry?.libraryId).toBe(other().id)
    })
  })
})
