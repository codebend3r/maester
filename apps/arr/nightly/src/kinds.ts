import { ARR_KINDS, type ArrKind } from '@/constants'
import { readBool, readStatistic } from '@/guards'

type ArrRecord = Record<string, unknown>

// Everything that differs between Sonarr, Radarr and Lidarr, so the rest of the job reads one shape.
type KindSpec = {
  apiBase: string
  collection: string
  titleKey: string
  fileCount: (record: ArrRecord) => number
  rescanCommand: string
  rescanBody: (id: number) => ArrRecord
}

export const KIND_SPECS = {
  [ARR_KINDS.sonarr]: {
    apiBase: '/api/v3',
    collection: '/series',
    titleKey: 'title',
    fileCount: (record) => readStatistic({ record, key: 'episodeFileCount' }),
    rescanCommand: 'RescanSeries',
    rescanBody: (id) => ({ seriesId: id }),
  },
  [ARR_KINDS.radarr]: {
    apiBase: '/api/v3',
    collection: '/movie',
    titleKey: 'title',
    fileCount: (record) => (readBool({ record, key: 'hasFile' }) ? 1 : 0),
    rescanCommand: 'RescanMovie',
    rescanBody: (id) => ({ movieIds: [id] }),
  },
  [ARR_KINDS.lidarr]: {
    apiBase: '/api/v1',
    collection: '/artist',
    titleKey: 'artistName',
    fileCount: (record) => readStatistic({ record, key: 'trackFileCount' }),
    rescanCommand: 'RescanArtist',
    rescanBody: (id) => ({ artistId: id }),
  },
} as const satisfies Record<ArrKind, KindSpec>
