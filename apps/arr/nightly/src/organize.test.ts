import { describe, expect, test } from 'bun:test'
import { ARR_KINDS } from '@/constants'
import { toItem } from '@/items'
import { organizeRequests, type Decide } from '@/organize'
import { fakeArr } from '@/test/fakeArr'

const movie = (genres: string[]) =>
  toItem({
    kind: ARR_KINDS.radarr,
    record: { id: 7, title: 'Beast', path: '/Meleys/Movies/Requests/Beast, The (2026)', genres },
  })

const roots = ['/Meleys/Movies', '/Meleys/Family Movies', '/Vermithor/Documentaries']

describe('organizeRequests', () => {
  test('a movie with one fitting kind still asks, and an answer outside the options falls back', async () => {
    const asked: string[][] = []
    const decide: Decide = async ({ options }) => {
      asked.push([...options])
      return 'cartoon'
    }
    const { client } = fakeArr({
      kind: ARR_KINDS.radarr,
      folders: roots,
      requestsRoot: '/Meleys/Movies/Requests',
    })
    const organized = await organizeRequests({
      client,
      items: [movie(['Family'])],
      isDryRun: true,
      decide,
    })
    expect(asked).toEqual([['movie', 'family']])
    expect(organized).toEqual({
      moved: [
        'Beast: /Meleys/Movies/Requests/Beast, The (2026) to /Meleys/Movies/B/Beast, The (2026)',
      ],
      held: [],
    })
  })

  test('the model picks among the options, and an existing target is held', async () => {
    const { client, sent } = fakeArr({
      kind: ARR_KINDS.radarr,
      folders: [...roots, '/Meleys/Family Movies/B/Beast, The (2026)'],
      requestsRoot: '/Meleys/Movies/Requests',
    })
    const organized = await organizeRequests({
      client,
      items: [movie(['Family'])],
      isDryRun: false,
      decide: async () => 'family',
    })
    expect(organized).toEqual({
      moved: [],
      held: ['Beast: /Meleys/Family Movies/B/Beast, The (2026) already exists, merge by hand'],
    })
    expect(sent).toEqual([])
  })

  test('Lidarr files nothing', async () => {
    const { client } = fakeArr({
      kind: ARR_KINDS.lidarr,
      folders: [],
      requestsRoot: '/Music/Requests',
    })
    expect(
      await organizeRequests({ client, items: [], isDryRun: false, decide: async () => undefined }),
    ).toEqual({ moved: [], held: [] })
  })
})
