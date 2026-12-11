import { HTTP_METHODS } from '@shared/http'
import type { ArrClient } from '@/client'
import { ARR_KINDS, QUERY_KEYS, ROUTES, type ArrKind } from '@/constants'
import { isRecordArray, messageOf, readBool, readNumber, readStatistic } from '@/guards'
import { inSequence } from '@/sequence'
import type { Item } from '@/types'

type Untracked = { count: number; skipped: string[] }

type UntrackArgs = { client: ArrClient; items: readonly Item[]; isDryRun: boolean }

type Untrack = (args: UntrackArgs) => Promise<Untracked>

type ArrRecord = Record<string, unknown>

type PutArgs = { client: ArrClient; path: string; body: ArrRecord; isDryRun: boolean }

const put = async ({ client, path, body, isDryRun }: PutArgs): Promise<void> => {
  if (isDryRun) return
  await client.request({ method: HTTP_METHODS.put, path, body })
}

const untrackMovies: Untrack = async ({ client, items, isDryRun }) => {
  const ids = items.filter((item) => item.isMonitored && item.fileCount > 0).map((item) => item.id)
  if (ids.length === 0) return { count: 0, skipped: [] }
  await put({
    client,
    path: ROUTES.movieEditor,
    body: { movieIds: ids, monitored: false },
    isDryRun,
  })
  return { count: ids.length, skipped: [] }
}

// The children a title is monitored through: a series' episodes, an artist's albums.
type ChildSpec = {
  list: string
  monitor: string
  idsKey: string
  parentKey: string
  hasFile: (record: ArrRecord) => boolean
}

const CHILDREN = {
  episodes: {
    list: ROUTES.episode,
    monitor: ROUTES.episodeMonitor,
    idsKey: 'episodeIds',
    parentKey: QUERY_KEYS.seriesId,
    hasFile: (record) => readBool({ record, key: 'hasFile' }),
  },
  albums: {
    list: ROUTES.album,
    monitor: ROUTES.albumMonitor,
    idsKey: 'albumIds',
    parentKey: QUERY_KEYS.artistId,
    hasFile: (record) => readStatistic({ record, key: 'trackFileCount' }) > 0,
  },
} as const satisfies Record<string, ChildSpec>

type ChildrenArgs = UntrackArgs & { spec: ChildSpec }

// One title at a time: a title the arr cannot list (Lidarr 500s on an artist with a duplicate album) is skipped, not the whole instance.
const untrackChildren = async ({
  client,
  items,
  isDryRun,
  spec,
}: ChildrenArgs): Promise<Untracked> => {
  const results = await inSequence({
    items: items.filter((item) => item.fileCount > 0),
    run: async (item): Promise<Untracked> => {
      try {
        const body = await client.request({
          method: HTTP_METHODS.get,
          path: spec.list,
          query: { [spec.parentKey]: String(item.id) },
        })
        const ids = (isRecordArray(body) ? body : [])
          .filter((record) => readBool({ record, key: 'monitored' }) && spec.hasFile(record))
          .map((record) => readNumber({ record, key: 'id' }))
        if (ids.length === 0) return { count: 0, skipped: [] }
        await put({
          client,
          path: spec.monitor,
          body: { [spec.idsKey]: ids, monitored: false },
          isDryRun,
        })
        return { count: ids.length, skipped: [] }
      } catch (error) {
        return { count: 0, skipped: [`${item.title}: ${messageOf(error).split('\n')[0]}`] }
      }
    },
  })
  return {
    count: results.reduce((total, result) => total + result.count, 0),
    skipped: results.flatMap((result) => result.skipped),
  }
}

const UNTRACKERS = {
  [ARR_KINDS.sonarr]: (args) => untrackChildren({ ...args, spec: CHILDREN.episodes }),
  [ARR_KINDS.radarr]: untrackMovies,
  [ARR_KINDS.lidarr]: (args) => untrackChildren({ ...args, spec: CHILDREN.albums }),
} as const satisfies Record<ArrKind, Untrack>

// Unmonitors what is already on disk so it is never grabbed again; what is missing stays monitored.
export const untrackDownloaded: Untrack = (args) => UNTRACKERS[args.client.instance.kind](args)
