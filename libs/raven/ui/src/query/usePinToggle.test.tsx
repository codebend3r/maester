import { describe, expect, it } from 'bun:test'
import { QueryClient } from '@tanstack/react-query'
import { act, waitFor } from '@testing-library/react'
import { type LibraryPin, PINS_CAP, type ServerId } from '@raven/core'
import { libraryPinsQuery } from '@/query/accountQueries'
import { usePinToggle } from '@/query/usePinToggle'
import type { SetPins } from '@/query/usePinsWrite'
import { MELEYS } from '@/test/fixtures'
import { renderQueryHook } from '@/test/renderQueryHook'

const USER_ID = 'viewer'
const PINNED_AT = '2026-11-01T00:00:00.000Z'
const FILMS: LibraryPin = { serverId: MELEYS.serverId, libraryId: 1, pinnedAt: PINNED_AT }

type SetUpProps = {
  /** The account's pins in the cache; undefined while they have not been read. */
  pins: readonly LibraryPin[] | undefined
  libraryId: number
  userId?: string | null
  serverId?: ServerId | null
  setPins?: SetPins
}

/** The toggle for one library over a cache holding the account's pins, and what it wrote. */
const setUp = ({
  pins,
  libraryId,
  userId = USER_ID,
  serverId = MELEYS.serverId,
  setPins = async () => undefined,
}: SetUpProps) => {
  const client = new QueryClient()
  const { queryKey } = libraryPinsQuery({ client: null, userId: USER_ID })
  if (pins !== undefined) client.setQueryData(queryKey, [...pins])
  const written: number[][] = []
  const { result } = renderQueryHook({
    client,
    hook: () =>
      usePinToggle({
        client: null,
        userId,
        serverId,
        libraryId,
        setPins: (next) => {
          written.push(next.map((pin) => pin.libraryId))
          return setPins(next)
        },
      }),
  })
  const held = () => (client.getQueryData(queryKey) ?? []).map((pin) => pin.libraryId)
  return { result, written, held }
}

describe('usePinToggle', () => {
  it('says whether the library is pinned on its server, and pins it at once when pressed', async () => {
    const answer = Promise.withResolvers<undefined>()
    const { result, written, held } = setUp({
      pins: [FILMS],
      libraryId: 2,
      setPins: () => answer.promise,
    })
    expect(result.current).toMatchObject({ isPinned: false, isFull: false })
    act(() => result.current?.toggle())
    await waitFor(() => expect(held()).toEqual([1, 2]))
    expect(written).toEqual([[1, 2]])
    answer.resolve(undefined)
  })

  it('unpins a pinned library, and puts the pin back when the database refuses', async () => {
    const { result, written, held } = setUp({
      pins: [FILMS],
      libraryId: 1,
      setPins: async () => {
        throw new Error('The database is away.')
      },
    })
    expect(result.current?.isPinned ?? null).toBe(true)
    act(() => result.current?.toggle())
    await waitFor(() => expect(written).toEqual([[]]))
    await waitFor(() => expect(held()).toEqual([1]))
  })

  it('is full for an unpinned library once the account holds every pin it may', () => {
    const pins = Array.from({ length: PINS_CAP }, (_, index) => ({
      ...FILMS,
      libraryId: index + 1,
    }))
    expect(setUp({ pins, libraryId: PINS_CAP + 1 }).result.current?.isFull ?? null).toBe(true)
    expect(setUp({ pins, libraryId: 1 }).result.current?.isFull ?? null).toBe(false)
  })

  it('is null where the account cannot pin: no one signed in, or a server with no id', () => {
    expect(setUp({ pins: [], libraryId: 1, userId: null }).result.current).toBeNull()
    expect(setUp({ pins: [], libraryId: 1, serverId: null }).result.current).toBeNull()
  })

  it('is null until the pins are read, so a press never writes a list built from none', () => {
    expect(setUp({ pins: undefined, libraryId: 1 }).result.current).toBeNull()
  })
})
