import { ITEM_TYPES, REQUEST_STATUSES, requestKeyOf } from '@raven/core'
import { describe, expect, it } from 'vitest'
import { RequestsController } from '@/requests/requestsController'
import { LIBRARY_HOLDINGS, type LibraryHolding } from '@/upcoming/libraryTitles'

const DUNE = { type: ITEM_TYPES.movie, tmdbId: '438631' } as const

const VIEWER = { seenItems: (itemIds: readonly number[]) => new Set(itemIds) }

const unused = () => Promise.reject(new Error('not asked here'))

const setUp = (held: LibraryHolding) => {
  const asked: string[] = []
  const controller = new RequestsController(
    {
      list: unused,
      everyone: unused,
      request: unused,
      holding: async (ask) => {
        asked.push(requestKeyOf(ask))
        return { status: REQUEST_STATUSES.downloaded }
      },
    },
    { canManage: () => false },
    { holdingOf: () => held },
  )
  return { asked, holding: () => controller.holding(DUNE.type, DUNE.tmdbId, VIEWER) }
}

describe('RequestsController.holding', () => {
  it('names the item of a title in a library the caller sees, asking its arr nothing', async () => {
    const { holding, asked } = setUp({ kind: LIBRARY_HOLDINGS.seen, itemId: 40 })
    expect(await holding()).toEqual({ status: REQUEST_STATUSES.downloaded, libraryItemId: 40 })
    expect(asked).toEqual([])
  })

  it('says nothing of a title only a locked library holds, its finished download included', async () => {
    const { holding, asked } = setUp({ kind: LIBRARY_HOLDINGS.hidden })
    expect(await holding()).toEqual({ status: null, libraryItemId: null })
    expect(asked).toEqual([])
  })

  it('asks the arr of a title no library holds', async () => {
    const { holding, asked } = setUp({ kind: LIBRARY_HOLDINGS.none })
    expect(await holding()).toEqual({ status: REQUEST_STATUSES.downloaded, libraryItemId: null })
    expect(asked).toEqual([requestKeyOf(DUNE)])
  })
})
