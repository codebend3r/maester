import { describe, expect, it } from 'bun:test'
import { QueryClient } from '@tanstack/react-query'
import { act, waitFor } from '@testing-library/react'
import type { LibraryPin } from '@raven/core'
import { libraryPinsQuery } from '@/query/accountQueries'
import { usePinList } from '@/query/usePinList'
import { MELEYS } from '@/test/fixtures'
import { renderQueryHook } from '@/test/renderQueryHook'

const USER_ID = 'viewer'
const PINNED_AT = '2026-11-01T00:00:00.000Z'
const pinOf = (libraryId: number): LibraryPin => ({
  serverId: MELEYS.serverId,
  libraryId,
  pinnedAt: PINNED_AT,
})

/** The list over a cache holding the account's pins, and what it wrote and reset. */
const setUp = (pins: readonly LibraryPin[] | undefined) => {
  const client = new QueryClient()
  const { queryKey } = libraryPinsQuery({ client: null, userId: USER_ID })
  if (pins !== undefined) client.setQueryData(queryKey, [...pins])
  const written: number[][] = []
  const resets: string[] = []
  const { result } = renderQueryHook({
    client,
    hook: () =>
      usePinList({
        client: null,
        userId: USER_ID,
        setPins: async (next) => {
          written.push(next.map((pin) => pin.libraryId))
        },
        resetPins: async () => {
          resets.push(USER_ID)
        },
      }),
  })
  const held = () => (client.getQueryData(queryKey) ?? []).map((pin) => pin.libraryId)
  return { result, written, resets, held }
}

describe('usePinList', () => {
  it('moves a pin and writes the whole list in its new order', async () => {
    const { result, written, held } = setUp([pinOf(1), pinOf(2), pinOf(3)])
    act(() =>
      result.current.move({
        pin: { serverId: MELEYS.serverId, libraryId: 3 },
        past: { serverId: MELEYS.serverId, libraryId: 2 },
      }),
    )
    await waitFor(() => expect(held()).toEqual([1, 3, 2]))
    expect(written).toEqual([[1, 3, 2]])
  })

  it('unpins one, keeping the rest in order', async () => {
    const { result, written } = setUp([pinOf(1), pinOf(2), pinOf(3)])
    act(() => result.current.unpin({ serverId: MELEYS.serverId, libraryId: 2 }))
    await waitFor(() => expect(written).toEqual([[1, 3]]))
  })

  it('writes nothing before the pins are read, so none are replaced by a list built from none', async () => {
    const { result, written } = setUp(undefined)
    act(() => result.current.unpin({ serverId: MELEYS.serverId, libraryId: 2 }))
    await waitFor(() => expect(result.current.failure).toBeNull())
    expect(written).toEqual([])
  })

  it('goes back to the owner pins', async () => {
    const { result, resets } = setUp([pinOf(1)])
    act(() => result.current.reset())
    await waitFor(() => expect(resets).toEqual([USER_ID]))
  })
})
