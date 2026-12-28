import type { StreamableFile } from '@nestjs/common'
import { LIBRARY_KINDS, MEDIA_SORTS, isMediaList, isShowListing } from '@raven/core'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { LibrariesRepository } from '@/libraries/librariesRepository'
import { WholeListings } from '@/libraries/wholeListings'
import { MediaIndex } from '@/media/mediaIndex'
import { RequestCosts } from '@/rateLimits/requestCosts'
import { STILL_CLOCK } from '@/test/clock'
import { testDatabase } from '@/test/database'
import { TEST_ACCOUNTS, repositories } from '@/test/repositories'

// More than two runs, and not a whole number of them.
const FILES = 230

const jsonOf = async (file: StreamableFile): Promise<unknown> => {
  const chunks: unknown[] = await file.getStream().toArray()
  return JSON.parse(chunks.map(String).join(''))
}

describe('a whole listing, read a run at a time', () => {
  const database = testDatabase('raven-whole-')
  const state = { libraryId: 0, emptyId: 0 }
  const costs = new RequestCosts(STILL_CLOCK)
  const whole = () => {
    const { media, orders } = repositories(database.get())
    return new WholeListings(orders, media, costs)
  }
  const listing = { search: '', sort: MEDIA_SORTS.titleDesc, seed: 0, account: TEST_ACCOUNTS.a }

  beforeAll(async () => {
    await database.open()
    const libraries = new LibrariesRepository(database.get())
    const create = (name: string): number =>
      libraries.create({ name, paths: [`/${name}`], settings: { kind: LIBRARY_KINDS.other } }).id
    state.libraryId = create('videos')
    state.emptyId = create('empty')
    const index = new MediaIndex(database.get())
    Array.from({ length: FILES }, (_, at) => at).forEach((at) =>
      index.insert({
        libraryId: state.libraryId,
        kind: LIBRARY_KINDS.other,
        file: { path: `/videos/Clip ${at}.mkv`, root: '/videos', size: 1, mtimeMs: 1 },
      }),
    )
  })

  afterAll(database.close)

  it('answers every video in the order asked for, however many runs it takes', async () => {
    const { libraryId } = state
    const items = await jsonOf(whole().mediaList({ ...listing, libraryId, request: {} }))
    if (!isMediaList(items)) throw new Error('Not a list of videos')
    expect(items).toHaveLength(FILES)
    expect(items.map(({ id }) => id)).toEqual(
      repositories(database.get())
        .media.list({ ...listing, libraryId })
        .map(({ id }) => id),
    )
  })

  it('answers an empty library as an empty list, and a show listing with its files left over', async () => {
    const { emptyId, libraryId } = state
    expect(
      await jsonOf(whole().mediaList({ ...listing, libraryId: emptyId, request: {} })),
    ).toEqual([])
    const shows = await jsonOf(whole().showList({ ...listing, libraryId, request: {} }))
    if (!isShowListing(shows)) throw new Error('Not a show listing')
    expect(shows.shows).toEqual([])
  })

  it('reads the order with the entries, so a scan that ends in between shows in both', async () => {
    const libraryId = new LibrariesRepository(database.get()).create({
      name: 'renamed',
      paths: ['/renamed'],
      settings: { kind: LIBRARY_KINDS.other },
    }).id
    const kind = LIBRARY_KINDS.other
    const index = new MediaIndex(database.get())
    const fileAt = (path: string) => ({ path, root: '/renamed', size: 1, mtimeMs: 1 })
    const at = new Date('2026-01-01T00:00:00Z')
    const id = index.insert({ libraryId, kind, file: fileAt('/renamed/Heat.mkv'), at })
    index.insert({ libraryId, kind, file: fileAt('/renamed/Ronin.mkv'), at })
    const sort = MEDIA_SORTS.changed
    const asked = whole().mediaList({ ...listing, sort, libraryId, request: {} })
    const later = new Date('2026-01-02T00:00:00Z')
    index.move({ id, kind, file: fileAt('/renamed/Heat 1080p.mkv'), at: later })
    const items = await jsonOf(asked)
    if (!isMediaList(items)) throw new Error('Not a list of videos')
    expect(items.map(({ fileName }) => fileName)).toEqual(['Heat 1080p.mkv', 'Ronin.mkv'])
  })

  it('answers several asked for at once, one that fails leaving the others to go on', async () => {
    const { libraryId } = state
    const { media, orders } = repositories(database.get())
    const listings = new WholeListings(orders, media, costs)
    const ask = () => jsonOf(listings.mediaList({ ...listing, libraryId, request: {} }))
    const read = vi.spyOn(media, 'getMany').mockImplementationOnce(() => {
      throw new Error('The disk is gone')
    })
    const [failed, ...others] = await Promise.allSettled([ask(), ask(), ask()])
    read.mockRestore()
    expect(failed).toMatchObject({ status: 'rejected' })
    others.forEach((answer) => {
      if (answer.status === 'rejected') throw answer.reason
      expect(answer.value).toHaveLength(FILES)
    })
  })
})
