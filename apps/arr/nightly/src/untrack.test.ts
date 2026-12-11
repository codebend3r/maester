import { describe, expect, test } from 'bun:test'
import { HTTP_METHODS } from '@shared/http'
import { ARR_KINDS } from '@/constants'
import { toItem } from '@/items'
import { fakeArr } from '@/test/fakeArr'
import { untrackDownloaded } from '@/untrack'

const radarr = () => fakeArr({ kind: ARR_KINDS.radarr, folders: [] })

describe('untrackDownloaded', () => {
  test('unmonitors the movies that have a file and leaves the missing ones monitored', async () => {
    const { client, sent } = radarr()
    const items = [
      toItem({
        kind: ARR_KINDS.radarr,
        record: { id: 1, title: 'A', monitored: true, hasFile: true },
      }),
      toItem({
        kind: ARR_KINDS.radarr,
        record: { id: 2, title: 'B', monitored: true, hasFile: false },
      }),
      toItem({
        kind: ARR_KINDS.radarr,
        record: { id: 3, title: 'C', monitored: false, hasFile: true },
      }),
    ]
    expect(await untrackDownloaded({ client, items, isDryRun: false })).toEqual({
      count: 1,
      skipped: [],
    })
    expect(sent.map(({ method, path, body }) => ({ method, path, body }))).toEqual([
      {
        method: HTTP_METHODS.put,
        path: '/movie/editor',
        body: { movieIds: [1], monitored: false },
      },
    ])
  })

  test('a dry run counts but sends nothing', async () => {
    const { client, sent } = radarr()
    const items = [
      toItem({
        kind: ARR_KINDS.radarr,
        record: { id: 1, title: 'A', monitored: true, hasFile: true },
      }),
    ]
    expect(await untrackDownloaded({ client, items, isDryRun: true })).toEqual({
      count: 1,
      skipped: [],
    })
    expect(sent).toEqual([])
  })
})
