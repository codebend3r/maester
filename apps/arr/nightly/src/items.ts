import { HTTP_METHODS } from '@shared/http'
import type { ArrClient } from '@/client'
import { SERIES_TYPES, type ArrKind } from '@/constants'
import { isRecordArray, readBool, readNumber, readString, readStrings } from '@/guards'
import { KIND_SPECS } from '@/kinds'
import type { Item } from '@/types'

type ToItemArgs = { kind: ArrKind; record: Record<string, unknown> }

export const toItem = ({ kind, record }: ToItemArgs): Item => {
  const spec = KIND_SPECS[kind]
  return {
    id: readNumber({ record, key: 'id' }),
    title: readString({ record, key: spec.titleKey }),
    path: readString({ record, key: 'path' }),
    isMonitored: readBool({ record, key: 'monitored' }),
    fileCount: spec.fileCount(record),
    genres: readStrings({ record, key: 'genres' }),
    isAnimeType: readString({ record, key: 'seriesType' }) === SERIES_TYPES.anime,
    runtime: readNumber({ record, key: 'runtime' }),
    overview: readString({ record, key: 'overview' }),
    record,
  }
}

type ClientArgs = { client: ArrClient }

export const readItems = async ({ client }: ClientArgs): Promise<Item[]> => {
  const { kind } = client.instance
  const { collection } = KIND_SPECS[kind]
  const body = await client.request({ method: HTTP_METHODS.get, path: collection })
  if (!isRecordArray(body)) throw new Error(`${collection} did not answer a list`)
  return body.map((record) => toItem({ kind, record }))
}
