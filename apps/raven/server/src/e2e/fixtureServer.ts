import { writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { LIBRARY_KINDS } from '@raven/core'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { wholeNumber } from '@shared/server'
import {
  FIXTURE_REQUESTS,
  fixtureRequestsFetch,
  UPCOMING_MOVIES,
  UPCOMING_SCORES,
  UPCOMING_SHOWS,
} from '@/e2e/fixtureRequests'
import { registerFixtureAccounts } from '@/e2e/fixtureAccounts'
import { switchableDeviceSignIn } from '@/e2e/fixtureDeviceSignIn'
import { runFixture } from '@/e2e/fixtureRun'
import { addChapters, encodeClip, encodeRichClip, encodeTrack } from '@/test/clips'
import { FAKE_MDBLIST_KEY, fakeTmdb } from '@/test/fakeTmdb'

/**
 * A real raven server for the device app's and Wren's Maestro flows (`apps/raven/app/e2e`,
 * `apps/wren/wren-app/e2e`): an open film library holding a movie, an open series library holding
 * two episodes and an open music library holding a three track FLAC album, with media tickets on.
 * The movie and the first episode are MKVs, which an Apple device plays through the server's HLS
 * remux; the second episode is an MP4 with an English and a Spanish sidecar and a chapter naming
 * its intro, which it plays as it is. Both are matched against a fake TMDB, which knows no
 * MusicBrainz release, so the album keeps its tags and no request leaves the Mac. The music library
 * is not in the hero, so the device app's hero is as it was without it. It listens on a fixed port
 * (`runFixture`). The web's browser suite starts it on a port of its own with the built web app's
 * folder, which it then serves beside its API, as raven's image does. Coming soon reads the same
 * fake TMDB's `/discover`, with the scores of the one title that is out from a fake MDBList, and
 * its requests go to a fake Radarr and Sonarr that the one fetch answers for
 * (`fixtureRequests.ts`), so a request is made end to end. A flow can switch on signing in by a
 * scanned code (`fixtureDeviceSignIn.ts`), off otherwise. A stand-in Supabase project answers on
 * the same origin (`fixtureAccounts.ts`), silent until a suite asks it to offer its account, so a
 * suite can sign in and approve a TV's code.
 */
const FIXTURE = {
  movie: { folder: 'Kestrel Point (2024)', file: 'Kestrel Point (2024).mkv' },
  show: {
    folder: join('Lantern Bay', 'Season 1'),
    file: 'Lantern Bay - S01E01 - Low Tide.mkv',
    direct: 'Lantern Bay - S01E02 - High Water.mp4',
    sidecar: 'Lantern Bay - S01E02 - High Water.en.srt',
    secondSidecar: 'Lantern Bay - S01E02 - High Water.es.srt',
  },
  album: {
    folder: join(FIXTURE_SERVER.album.artist, FIXTURE_SERVER.album.title),
    tags: {
      album: FIXTURE_SERVER.album.title,
      album_artist: FIXTURE_SERVER.album.artist,
      artist: FIXTURE_SERVER.album.artist,
      genre: FIXTURE_SERVER.album.genre,
      date: '2024',
    },
    // Long enough that a flow reads the bar before the track ends and the next one starts.
    seconds: 20,
  },
} as const

const tmdb = fakeTmdb({
  movies: [
    { id: 9001, title: FIXTURE_SERVER.movie.title, released: '2024-03-08' },
    ...UPCOMING_MOVIES,
  ],
  shows: [
    {
      id: 9002,
      title: FIXTURE_SERVER.show.title,
      first: '2024-01-05',
      seasons: {
        1: [
          { number: 1, title: FIXTURE_SERVER.show.episodes[0], aired: '2024-01-05' },
          { number: 2, title: FIXTURE_SERVER.show.episodes[1], aired: '2024-01-12' },
        ],
      },
    },
    ...UPCOMING_SHOWS,
  ],
  mdblist: UPCOMING_SCORES,
})

const CUES = ['1', '00:00:02,000 --> 00:00:05,000', 'The tide is turning.', ''].join('\n')

// The sidecar's one cue lasts nearly all of the clip, so a player paused anywhere shows it.
const SIDECAR_CUES = [
  '1',
  '00:00:01,000 --> 00:00:58,000',
  FIXTURE_SERVER.show.cues.english,
  '',
].join('\n')

// The same stretch in a second language, so a player has two subtitle tracks to switch between.
const SPANISH_CUES = [
  '1',
  '00:00:01,000 --> 00:00:58,000',
  FIXTURE_SERVER.show.cues.spanish,
  '',
].join('\n')

// How long the second episode runs, in seconds.
const DIRECT_SECONDS = 60

const fixtureWebDir = process.env[FIXTURE_SERVER.env.webDir]?.trim() ?? ''

await runFixture({
  name: 'fixture server',
  port: wholeNumber(process.env[FIXTURE_SERVER.env.port]) ?? FIXTURE_SERVER.appPort,
  webDir: fixtureWebDir === '' ? null : resolve(fixtureWebDir),
  metadataFetchFor: () => fixtureRequestsFetch({ tmdb: tmdb.fetch }),
  requests: FIXTURE_REQUESTS,
  mdblistApiKey: FAKE_MDBLIST_KEY,
  extend: (server) => {
    switchableDeviceSignIn(server)
    registerFixtureAccounts(server)
  },
  prepare: async ({ media }) => {
    const movies = join(media, 'movies')
    const shows = join(media, 'shows')
    const music = join(media, 'music')
    const { album } = FIXTURE
    const direct = join(shows, FIXTURE.show.folder, FIXTURE.show.direct)
    const { intro } = FIXTURE_SERVER.show
    await Promise.all([
      ...FIXTURE_SERVER.album.tracks.map((title, index) =>
        encodeTrack({
          path: join(music, album.folder, `0${index + 1} ${title}.flac`),
          seconds: album.seconds,
          tags: { ...album.tags, title, track: String(index + 1) },
        }),
      ),
      encodeRichClip({
        path: join(movies, FIXTURE.movie.folder, FIXTURE.movie.file),
        seconds: 60,
        cues: CUES,
      }),
      encodeRichClip({ path: join(shows, FIXTURE.show.folder, FIXTURE.show.file), cues: CUES }),
      encodeClip({ path: direct, seconds: DIRECT_SECONDS }),
    ])
    // A chapter named for the intro is all the scan needs to offer Skip intro on it.
    await addChapters({
      path: direct,
      chapters: [
        { start: 0, end: intro.start, title: 'Cold open' },
        { start: intro.start, end: intro.end, title: 'Intro' },
        { start: intro.end, end: DIRECT_SECONDS, title: 'Episode' },
      ],
    })
    await Promise.all([
      writeFile(join(shows, FIXTURE.show.folder, FIXTURE.show.sidecar), SIDECAR_CUES),
      writeFile(join(shows, FIXTURE.show.folder, FIXTURE.show.secondSidecar), SPANISH_CUES),
    ])
    return [
      {
        name: FIXTURE_SERVER.movie.library,
        paths: [movies],
        settings: { kind: LIBRARY_KINDS.movies },
      },
      {
        name: FIXTURE_SERVER.show.library,
        paths: [shows],
        settings: { kind: LIBRARY_KINDS.shows },
      },
      {
        name: FIXTURE_SERVER.album.library,
        paths: [music],
        settings: { kind: LIBRARY_KINDS.music, inHero: false },
      },
    ]
  },
})
