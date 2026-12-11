import { describe, expect, test } from 'bun:test'
import { HTTP_METHODS } from '@shared/http'
import { ARR_KINDS, PATH_OUTCOMES } from '@/constants'
import { toItem } from '@/items'
import { isUnresolved, repairInvalidPaths } from '@/paths'
import { fakeArr } from '@/test/fakeArr'

const series = (id: number, path: string) =>
  toItem({
    kind: ARR_KINDS.sonarr,
    record: { id, title: `Show ${id}`, path, statistics: { episodeFileCount: 3 } },
  })

describe('repairInvalidPaths', () => {
  test('repoints a title to the one folder of its name and rescans it', async () => {
    const { client, sent } = fakeArr({
      kind: ARR_KINDS.sonarr,
      folders: ['/TV/A/Alpha', '/Old/Beta', '/TV/B/Beta'],
    })
    const items = [series(1, '/TV/A/Alpha'), series(2, '/TV/C/Beta'), series(3, '/TV/B/Gamma')]
    const repaired = await repairInvalidPaths({
      client,
      items,
      missingRoots: [],
      isDryRun: false,
    })
    expect(repaired).toEqual([
      {
        title: 'Show 2',
        path: '/TV/C/Beta',
        outcome: PATH_OUTCOMES.repointed,
        target: '/TV/B/Beta',
      },
      { title: 'Show 3', path: '/TV/B/Gamma', outcome: PATH_OUTCOMES.nowhere },
    ])
    expect(repaired.map(isUnresolved)).toEqual([false, true])
    expect(sent.map(({ method, path }) => ({ method, path }))).toEqual([
      { method: HTTP_METHODS.put, path: '/series/2' },
      { method: HTTP_METHODS.post, path: '/command' },
    ])
  })

  test('a title under a missing root is never repointed into another missing root', async () => {
    const { client, sent } = fakeArr({ kind: ARR_KINDS.sonarr, folders: ['/Gone/Alpha'] })
    const repaired = await repairInvalidPaths({
      client,
      items: [series(1, '/Gone/Alpha')],
      missingRoots: ['/Gone'],
      isDryRun: true,
    })
    expect(repaired).toEqual([
      { title: 'Show 1', path: '/Gone/Alpha', outcome: PATH_OUTCOMES.nowhere },
    ])
    expect(sent).toEqual([])
  })
})
