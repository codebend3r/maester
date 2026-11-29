import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { LibraryPin } from '@raven/core'
import { libraryPinsQuery } from '@/query/accountQueries'
import { afterPins } from '@/query/invalidate'
import { edit, useOptimisticMutation } from '@/query/optimistic'
import { mutationKeys } from '@/query/queryClient'

/** Writes the account's whole list of pins, in its order, to its database. */
export type SetPins = (pins: readonly LibraryPin[]) => Promise<unknown>

/** What reads the account's pins, and who is signed in, as the pins query takes them. */
export type PinsReader = Parameters<typeof libraryPinsQuery>[0]

type UsePinsWriteProps = PinsReader & { setPins: SetPins }

/**
 * The account's pins as the cache holds them, undefined until they have been read, and the way
 * to write them as one ordered list, shown at once and put back if the database refuses it. Each
 * change is the whole list as it should read after it, built from the pins read, so nothing
 * writes before they are: a list built from none would replace every pin the account keeps.
 * The writes go one at a time, in the order they were made, so quick presses never cross.
 */
export const usePinsWrite = ({ client, userId, setPins }: UsePinsWriteProps) => {
  const queryClient = useQueryClient()
  const pinsQuery = libraryPinsQuery({ client, userId })
  const { queryKey } = pinsQuery
  const held = useQuery(pinsQuery).data
  const write = useOptimisticMutation({
    mutationKey: mutationKeys.pin,
    mutationFn: setPins,
    edits: (next: readonly LibraryPin[]) => [edit({ queryKey, update: () => [...next] })],
    settle: () => afterPins(queryClient),
  })
  return { held, mutate: write.mutate, failure: write.failure }
}
