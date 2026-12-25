import { ALBUM_TYPES, AUDIO_CODECS, type AlbumSummary, MATCH_STATES, type Track } from '@raven/core'

import type { DownloadEntry } from '@/downloads/downloadEntries'

export const SERVER_ID = 'raven'

// The album every downloads test takes its songs from.
export const ALBUM: AlbumSummary = {
  id: 7,
  libraryId: 5,
  title: 'Morning Chorus',
  sortTitle: 'Morning Chorus',
  year: 2026,
  releaseDate: null,
  type: ALBUM_TYPES.album,
  artists: [{ id: 1, name: 'The Fixture Birds' }],
  isCompilation: false,
  trackCount: 2,
  duration: 40,
  coverVersion: 'v1',
  match: MATCH_STATES.matched,
  addedAt: '2026-10-01T00:00:00Z',
}

type TrackForProps = { id: number; number: number; duration?: number }

// A FLAC of the album at 900 kbps, twenty seconds long unless said otherwise.
export const trackFor = ({ id, number, duration = 20 }: TrackForProps): Track => ({
  id,
  libraryId: ALBUM.libraryId,
  albumId: ALBUM.id,
  title: `Track ${id}`,
  disc: 1,
  number,
  duration,
  artists: ALBUM.artists,
  container: 'flac',
  codec: AUDIO_CODECS.flac,
  bitrate: 900_000,
  sampleRate: 44_100,
  bitDepth: 16,
  isLossless: true,
  mbid: null,
  addedAt: ALBUM.addedAt,
  album: { title: ALBUM.title, coverVersion: ALBUM.coverVersion },
  gain: { track: null, album: null, trackPeak: null, albumPeak: null },
})

type EntryAtProps = Pick<DownloadEntry, 'status'> & { id: number }

// A song's download from the album's page, as far along as `status` says.
export const entryAt = ({ id, status }: EntryAtProps): DownloadEntry => ({
  mediaId: id,
  serverId: SERVER_ID,
  kbps: null,
  bytes: 0,
  path: `downloads/${SERVER_ID}/${id}/media.flac`,
  coverPath: null,
  track: trackFor({ id, number: id }),
  album: ALBUM,
  status,
  queueStamp: 1,
})
