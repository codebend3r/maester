import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { HERO_PICK_KINDS, HERO_TYPES, type Hero, LIBRARY_KINDS } from '@raven/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '@/app'
import { MetadataService } from '@/metadata/metadataService'
import { ScannerService } from '@/scanner/scannerService'
import { NOT_WATCHING, adminCookie, testConfig } from '@/test/app'
import { encodeImage, encodeTrack } from '@/test/clips'
import { fakeMusicBrainz } from '@/test/fakeMusicBrainz'
import { apiFor } from '@/test/server'
import { ThumbnailService } from '@/thumbnails/thumbnailService'

type AlbumTagsProps = { artist: string; album: string; date: string }

const albumTags = ({ artist, album, date }: AlbumTagsProps) => ({
  artist,
  album,
  album_artist: artist,
  date,
  title: 'One',
  track: '1',
})

// The albums a hero shows, in order, by title; a title that is no album reads as empty.
const albumsOf = (hero: Hero): string[] =>
  hero.map((entry) => (entry.type === HERO_TYPES.albums ? entry.album.title : ''))

describe('home hero with albums', () => {
  const state: { root: string; admin: string; app: NestFastifyApplication | null } = {
    root: '',
    admin: '',
    app: null,
  }
  const app = (): NestFastifyApplication => {
    if (!state.app) throw new Error('app not started')
    return state.app
  }
  const api = () => apiFor({ app: app(), cookie: state.admin })
  const at = (...parts: string[]) => join(state.root, 'Music', ...parts)

  beforeAll(async () => {
    state.root = await mkdtemp(join(tmpdir(), 'raven-hero-albums-'))
    const cover = join(state.root, 'cover.jpg')
    await encodeImage({ path: cover, size: '300x300' })
    await encodeTrack({
      path: at('Radiohead', 'OK Computer', '01 One.flac'),
      tags: albumTags({ artist: 'Radiohead', album: 'OK Computer', date: '1997' }),
      cover,
    })
    await encodeTrack({
      path: at('Charli', 'Brat', '01 One.flac'),
      tags: albumTags({ artist: 'Charli XCX', album: 'Brat', date: '2024' }),
      cover,
    })
    await encodeTrack({
      path: at('Nobody', 'Bare', '01 One.flac'),
      tags: albumTags({ artist: 'Nobody', album: 'Bare', date: '2025' }),
    })
    const musicBrainz = fakeMusicBrainz({ releases: [] })
    state.app = await createApp({
      config: testConfig({ dataDir: join(state.root, 'data'), mediaDir: state.root }),
      metadataFetch: musicBrainz.fetch,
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
    await app().get(ScannerService).whenIdle(library.id)
    await app().get(ThumbnailService).whenIdle()
    await app().get(MetadataService).whenIdle()
  })

  afterAll(async () => {
    await state.app?.close()
    await rm(state.root, { recursive: true, force: true, maxRetries: 5 })
  })

  it("shows a music library's newest albums with a cover, with their artists as the line", async () => {
    const hero = await api().getHero()
    expect(albumsOf(hero)).toEqual(['Brat', 'OK Computer'])
    expect(hero[0]?.line).toBe('Charli XCX')
  })

  it('finds albums to add by title, and shows a curated album in its place', async () => {
    const found = await api().searchHeroCandidates('computer')
    expect(albumsOf(found)).toEqual(['OK Computer'])
    const [okComputer] = found
    if (okComputer?.type !== HERO_TYPES.albums) throw new Error('No album found')

    const curated = await api().setHeroCuration({
      picks: [{ kind: HERO_PICK_KINDS.album, id: okComputer.album.id }],
    })
    expect(curated.isCurated).toBe(true)
    expect(albumsOf(await api().getHero())).toEqual(['OK Computer'])
    await api().setHeroCuration({ picks: [] })
  })

  it('leaves an album with no cover out of the search', async () => {
    expect(await api().searchHeroCandidates('bare')).toEqual([])
  })
})
