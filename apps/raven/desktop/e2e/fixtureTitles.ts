import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'
import type { MediaItem } from '@raven/core'
import { CLIP_SECONDS } from '@/e2e/clips'
import { containerOf } from '@/e2e/fixtureFiles'
import {
  FIXTURE_ITEMS,
  FIXTURE_MEDIA,
  FIXTURE_TITLE_ITEMS,
  FIXTURE_TITLES,
} from '@/e2e/fixtureLibrary'
import { FIXTURE_MUSIC } from '@/e2e/fixtureMusic'
import { mediaItemFor } from '@/shared/test/mediaItem'

// The clips a fixture serves; with `music`, a track's file, it also holds a music library.
export type FixtureClips = { first: string; second: string; tracks: string; music?: string }

// A title the fixture serves: what it is called, the library it sits in, and its file.
type FixtureTitle = { title: string; libraryId: number; path: string; bytes: Buffer }

export type FixtureTitles = {
  // Each title's file, by its media id.
  titles: ReadonlyMap<number, FixtureTitle>
  // Each title as `GET /api/media/:id` answers it to an account that has watched nothing.
  media: ReadonlyMap<number, MediaItem>
  // Whether it holds the music library's track.
  hasMusic: boolean
}

type LoadTitlesProps = { clips: FixtureClips }

/**
 * Reads the clips into the fixture's titles: two movies, the redirecting and the page titles
 * over the track clip, and the show's two episodes, plus the music track when it is given one.
 * Each title reports its file's real size, as a download checks the bytes against it.
 */
export const loadTitles = async ({ clips }: LoadTitlesProps): Promise<FixtureTitles> => {
  const musicPath = clips.music ?? null
  const [tracksBytes, firstBytes, secondBytes, musicBytes] = await Promise.all([
    readFile(clips.tracks),
    readFile(clips.first),
    readFile(clips.second),
    musicPath === null ? null : readFile(musicPath),
  ])
  const movies = FIXTURE_ITEMS.library
  const shows = FIXTURE_ITEMS.showLibrary
  const tracks = { path: clips.tracks, bytes: tracksBytes }
  const music: readonly (readonly [number, FixtureTitle])[] =
    musicPath === null || musicBytes === null
      ? []
      : [
          [
            FIXTURE_MUSIC.track,
            {
              title: FIXTURE_MUSIC.trackTitle,
              libraryId: FIXTURE_MUSIC.library,
              path: musicPath,
              bytes: musicBytes,
            },
          ],
        ]
  const titles: ReadonlyMap<number, FixtureTitle> = new Map([
    [FIXTURE_MEDIA.first, { title: FIXTURE_TITLES.first, libraryId: movies, ...tracks }],
    [
      FIXTURE_MEDIA.second,
      { title: FIXTURE_TITLES.second, libraryId: movies, path: clips.second, bytes: secondBytes },
    ],
    [FIXTURE_MEDIA.redirecting, { title: 'Fixture Three', libraryId: movies, ...tracks }],
    [FIXTURE_MEDIA.page, { title: 'Fixture Four', libraryId: movies, ...tracks }],
    [
      FIXTURE_MEDIA.firstEpisode,
      {
        title: FIXTURE_TITLES.firstEpisode,
        libraryId: shows,
        path: clips.first,
        bytes: firstBytes,
      },
    ],
    [
      FIXTURE_MEDIA.secondEpisode,
      {
        title: FIXTURE_TITLES.secondEpisode,
        libraryId: shows,
        path: clips.second,
        bytes: secondBytes,
      },
    ],
    ...music,
  ])
  const media: ReadonlyMap<number, MediaItem> = new Map(
    [...titles].map(([mediaId, { title, libraryId, path, bytes }]): [number, MediaItem] => [
      mediaId,
      mediaItemFor({
        id: mediaId,
        libraryId,
        title,
        duration: CLIP_SECONDS,
        fileName: basename(path),
        size: bytes.length,
        container: containerOf(path),
        item: FIXTURE_TITLE_ITEMS.get(mediaId) ?? null,
      }),
    ]),
  )
  return { titles, media, hasMusic: music.length > 0 }
}
