import { type LibraryPin, pinnedIdsListedOn } from '@raven/core'
import { activePinServerIdOf } from '@raven/native/headless'
import {
  type PinList,
  type PinToggle,
  afterPins,
  edit,
  libraryPinsQuery,
  mutationKeys,
  pinsCustomQuery,
  useOptimisticMutation,
  usePinList as usePinListOn,
  usePinToggle as usePinToggleOn,
} from '@raven/ui/headless'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useAccountSession } from '@/account/session'
import { type PinPlacement, pinsPlaced } from '@/queries/pinsPlaced'
import type { AppQueries } from '@/queries/useAppQueries'
import { accountServers, useActiveServer } from '@/stores/activeServer'

// One empty list while there are no pins, so what is built from them is not built again.
const NO_PINS: readonly LibraryPin[] = []

const useUserId = (): string | null => useAccountSession((state) => state.session?.userId ?? null)

// The account's pins on every server in its order: its own, or the owner's while it follows them.
export const usePins = (): readonly LibraryPin[] =>
  useQuery(libraryPinsQuery({ client: accountServers, userId: useUserId() })).data ?? NO_PINS

// Whether the account keeps pins of its own; false while it follows the owner's, and for the owner.
export const usePinsAreCustom = (): boolean =>
  !!useQuery(pinsCustomQuery({ client: accountServers, userId: useUserId() })).data

// The account's pins as a list it orders, unpins from, or puts back to the owner's default.
export const usePinList = (): PinList =>
  usePinListOn({
    client: accountServers,
    userId: useUserId(),
    setPins: accountServers.setPins,
    resetPins: accountServers.resetPins,
  })

/**
 * Drops a pin anywhere in the account's list, as a finger drags it: shown at once and put back if
 * the account refuses it, in turn with every other change to the pins. Nothing is written before
 * the pins are read, since a list built from none would replace them all.
 */
export const usePinPlacement = () => {
  const queryClient = useQueryClient()
  const pinsQuery = libraryPinsQuery({ client: accountServers, userId: useUserId() })
  const held = useQuery(pinsQuery).data
  const write = useOptimisticMutation({
    mutationKey: mutationKeys.pin,
    mutationFn: accountServers.setPins,
    edits: (next: readonly LibraryPin[]) => [
      edit({ queryKey: pinsQuery.queryKey, update: () => [...next] }),
    ],
    settle: () => afterPins(queryClient),
  })
  return {
    place: (placement: PinPlacement): void => {
      if (held !== undefined) write.mutate(pinsPlaced({ pins: held, ...placement }))
    },
    failure: write.failure,
  }
}

type PinnedHereProps = Pick<AppQueries, 'queries'>

/**
 * The ids of the libraries pinned on the server in use that it lists for this viewer, in the
 * account's order, so the owner's pin on a library a member may not see never empties the
 * member's Home.
 */
export const usePinnedHere = ({ queries }: PinnedHereProps): readonly number[] => {
  const pins = usePins()
  const serverId = useActiveServer(activePinServerIdOf)
  const { data: libraries } = useQuery(queries.librariesQuery)
  return useMemo(
    () => pinnedIdsListedOn({ pins, serverId, libraries }),
    [pins, serverId, libraries],
  )
}

/**
 * Pin as a toggle for a library on the server in use; a new pin goes last in the account's list.
 * The owner's pins are every account's default, so the owner's press reaches everyone who still
 * follows them, and anyone else's first press makes the list their own. Null while no one is
 * signed in, or on a home too old to say its id.
 */
export const usePinToggle = (libraryId: number): PinToggle | null =>
  usePinToggleOn({
    client: accountServers,
    userId: useUserId(),
    serverId: useActiveServer(activePinServerIdOf),
    libraryId,
    setPins: accountServers.setPins,
  })
