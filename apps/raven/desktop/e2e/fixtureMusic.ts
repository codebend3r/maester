import {
  ALBUM_TYPES,
  type AlbumDetails,
  type AlbumSummary,
  isAlbumDetails,
  isRecentAlbums,
  MATCH_STATES,
  type RecentAlbums,
  type Track,
} from '@raven/core'
import { CLIP_SECONDS } from '@/e2e/clips'

// The music the fixture holds once it is given a track's file: a library with one album of one track.
export const FIXTURE_MUSIC = {
  library: 3,
  libraryName: 'Fixture Music',
  album: 71,
  albumTitle: 'Swells',
  artist: 72,
  artistName: 'The Fixtures',
  // The track's media id, which its file is asked for by.
  track: 7,
  trackTitle: 'Swell 01',
} as const

const ADDED_AT = '2026-11-01T00:00:00.000Z'
const ARTISTS = [{ id: FIXTURE_MUSIC.artist, name: FIXTURE_MUSIC.artistName }]

const ALBUM: AlbumSummary = {
  id: FIXTURE_MUSIC.album,
  libraryId: FIXTURE_MUSIC.library,
  title: FIXTURE_MUSIC.albumTitle,
  sortTitle: FIXTURE_MUSIC.albumTitle,
  year: 2026,
  releaseDate: '2026',
  type: ALBUM_TYPES.album,
  artists: ARTISTS,
  isCompilation: false,
  trackCount: 1,
  duration: CLIP_SECONDS,
  coverVersion: null,
  match: MATCH_STATES.matched,
  addedAt: ADDED_AT,
}

const TRACK: Track = {
  id: FIXTURE_MUSIC.track,
  libraryId: FIXTURE_MUSIC.library,
  albumId: FIXTURE_MUSIC.album,
  title: FIXTURE_MUSIC.trackTitle,
  disc: 1,
  number: 1,
  duration: CLIP_SECONDS,
  artists: ARTISTS,
  container: 'flac',
  codec: 'flac',
  bitrate: 900_000,
  sampleRate: 44_100,
  bitDepth: 16,
  isLossless: true,
  mbid: null,
  addedAt: ADDED_AT,
  album: { title: FIXTURE_MUSIC.albumTitle, coverVersion: null },
  gain: { track: null, album: null, trackPeak: null, albumPeak: null },
}

export type FixtureMusic = {
  albums: readonly AlbumSummary[]
  // What `GET /api/albums/:id` answers for the one album.
  album: AlbumDetails
  // What `GET /api/music/recent` answers: nothing played yet, the album as the last added.
  recent: RecentAlbums
}

// The music routes' answers, checked against core's guards as the library's are.
export const musicOf = (): FixtureMusic => {
  const album: AlbumDetails = {
    album: ALBUM,
    label: null,
    genres: [],
    mbid: null,
    discCount: 1,
    tracks: [TRACK],
    isFavourite: false,
  }
  const recent: RecentAlbums = { played: [], added: [ALBUM] }
  if (!isAlbumDetails(album) || !isRecentAlbums(recent)) {
    throw new Error('The fixture music is not what the server answers')
  }
  return { albums: [ALBUM], album, recent }
}
