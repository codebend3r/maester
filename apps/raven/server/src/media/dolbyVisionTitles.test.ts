import { DOLBY_VISION_PROFILES } from '@raven/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { LibrariesRepository } from '@/libraries/librariesRepository'
import { DolbyVisionTitles } from '@/media/dolbyVisionTitles'
import { MediaIndex } from '@/media/mediaIndex'
import { BLANK_ITEM, type FetchedItem } from '@/metadata/tmdbShapes'
import { testDatabase } from '@/test/database'
import { planLikeProduction, tracedDatabase } from '@/test/queryPlans'
import { TEST_ACCOUNTS, repositories } from '@/test/repositories'

const PROBE = {
  duration: 60,
  width: 3840,
  height: 2160,
  videoCodec: 'hevc',
  videoBitDepth: 10,
  hdr: true,
  isDolbyVisionOnly: false,
  dolbyVisionProfile: null,
  audioCodec: 'eac3',
  audioChannels: 6,
  bitrate: 20_000_000,
}

const TRACKS = { audio: [], subtitles: [], defaultAudio: null, frameRate: 24 }

type FetchedProps = Pick<FetchedItem, 'type' | 'tmdbId' | 'title'> & { number?: number | null }

const fetched = ({ type, tmdbId, title, number = null }: FetchedProps): FetchedItem => ({
  ...BLANK_ITEM,
  type,
  tmdbId,
  number,
  title,
})

describe('what in a library is Dolby Vision', () => {
  const database = testDatabase('raven-dolby-vision-')
  const state = { libraryId: 0, emptyId: 0 }
  const titles = () => new DolbyVisionTitles(database.get(), repositories(database.get()).media)

  // Each file's picture: plain HDR, Dolby Vision profile 5, or profile 7, a 4K Blu-ray's.
  const PICTURES = {
    hdr: { isDolbyVisionOnly: false, dolbyVisionProfile: null },
    dv5: { isDolbyVisionOnly: true, dolbyVisionProfile: 5 },
    dv7: { isDolbyVisionOnly: false, dolbyVisionProfile: DOLBY_VISION_PROFILES.dualLayer },
  } as const

  type Picture = keyof typeof PICTURES

  type AddFileProps = { libraryId: number; name: string; picture: Picture }

  const addFile = ({ libraryId, name, picture }: AddFileProps): number => {
    const index = new MediaIndex(database.get())
    const id = index.insert({
      libraryId,
      kind: 'shows',
      file: { path: `/tv/${name}`, root: '/tv', size: 100, mtimeMs: 1 },
    })
    index.saveProbe({ id, probe: { ...PROBE, ...PICTURES[picture] }, tracks: TRACKS, chapters: [] })
    return id
  }

  type AddShowProps = { title: string; episodes: readonly Picture[] }

  // A show of one season, an episode file for each entry, in that entry's picture.
  const addShow = ({ title, episodes }: AddShowProps) => {
    const { metadata } = repositories(database.get())
    const showId = metadata.save({ item: fetched({ type: 'show', tmdbId: title, title }) })
    const seasonId = metadata.save({
      item: fetched({ type: 'season', tmdbId: `${title}-1`, title, number: 1 }),
      parentId: showId,
    })
    episodes.forEach((picture, position) => {
      const number = position + 1
      const episodeId = metadata.save({
        item: fetched({
          type: 'episode',
          tmdbId: `${title}-1-${number}`,
          title: `Episode ${number}`,
          number,
        }),
        parentId: seasonId,
      })
      const id = addFile({
        libraryId: state.libraryId,
        name: `${title} - S01E0${number}.mkv`,
        picture,
      })
      metadata.link({ mediaIds: [id], itemIds: [episodeId] })
    })
  }

  beforeAll(async () => {
    await database.open()
    const libraries = new LibrariesRepository(database.get())
    state.libraryId = libraries.create({
      name: 'TV 4K',
      paths: ['/tv'],
      settings: { kind: 'shows' },
    }).id
    state.emptyId = libraries.create({
      name: 'TV',
      paths: ['/tv-hd'],
      settings: { kind: 'shows' },
    }).id
    addShow({ title: 'Purple', episodes: ['dv5', 'hdr', 'dv7'] })
    addShow({ title: 'Disc', episodes: ['dv7', 'hdr'] })
    addShow({ title: 'Clean', episodes: ['hdr', 'hdr'] })
    addFile({ libraryId: state.libraryId, name: 'Loose.mkv', picture: 'dv5' })
    addFile({ libraryId: state.libraryId, name: 'Blu-ray.mkv', picture: 'dv7' })
    addFile({ libraryId: state.emptyId, name: 'Other.mkv', picture: 'hdr' })
  })

  afterAll(database.close)

  it('lists each show with how many of its episodes are, profile 5 or 7, and the files that are no show’s', () => {
    const listing = titles().list({ libraryId: state.libraryId, account: TEST_ACCOUNTS.a })
    expect(
      listing.shows.map(({ entry, episodes }) => [entry.show.title, episodes, entry.episodes]),
    ).toEqual([
      ['Disc', 1, 2],
      ['Purple', 2, 3],
    ])
    expect(
      listing.files.map(({ media }) => [
        media.fileName,
        media.isDolbyVisionOnly,
        media.dolbyVisionProfile,
      ]),
    ).toEqual([
      ['Blu-ray.mkv', false, DOLBY_VISION_PROFILES.dualLayer],
      ['Loose.mkv', true, 5],
    ])
  })

  it('finds the files through the library’s Dolby Vision index, with a real library’s statistics', () => {
    planLikeProduction(database.get())
    const traced = tracedDatabase(database.get())
    try {
      new DolbyVisionTitles(traced.database, repositories(traced.database).media).count(
        state.libraryId,
      )
      expect(traced.steps().map(({ detail }) => detail)).toContainEqual(
        expect.stringMatching(/^SEARCH m USING (COVERING )?INDEX media_library_dolby_vision \(/),
      )
    } finally {
      traced.database.onModuleDestroy()
    }
  })

  it('counts the titles it lists, and none in a library without any', () => {
    expect(titles().count(state.libraryId)).toBe(4)
    expect(titles().count(state.emptyId)).toBe(0)
    expect(titles().list({ libraryId: state.emptyId, account: TEST_ACCOUNTS.a })).toEqual({
      shows: [],
      files: [],
    })
  })
})
