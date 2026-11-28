import { type LibraryPin, pinnedIdsListedOn } from '@raven/core'
import { activePinServerIdOf } from '@raven/native/headless'
import {
  type PinToggle,
  libraryPinsQuery,
  usePinToggle as usePinToggleOn,
} from '@raven/ui/headless'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useAccountSession } from '@/account/session'
import type { AppQueries } from '@/queries/useAppQueries'
import { accountServers, useActiveServer } from '@/stores/activeServer'

// One empty list while there are no pins, so what is built from them is not built again.
const NO_PINS: readonly LibraryPin[] = []

/** The owner's pins on every server, which every approved account reads. */
export const usePins = (): readonly LibraryPin[] => {
  const userId = useAccountSession((state) => state.session?.userId ?? null)
  return useQuery(libraryPinsQuery({ client: accountServers, userId })).data ?? NO_PINS
}

type PinnedHereProps = Pick<AppQueries, 'queries'>

/**
 * The ids of the libraries pinned on the server in use that it lists for this viewer, so the
 * owner's pin on a library a member may not see never empties the member's Home.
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
 * Pin as a toggle for a library on the server in use, kept in the owner's rows for that server
 * and library; every approved account reads the owner's pins, so it shows in the menus and on
 * Home of everyone, on every device. Only the owner's card asks for it. Null while no one is
 * signed in, or on a home too old to say its id.
 */
export const usePinToggle = (libraryId: number): PinToggle | null =>
  usePinToggleOn({
    userId: useAccountSession((state) => state.session?.userId ?? null),
    serverId: useActiveServer(activePinServerIdOf),
    libraryId,
    pins: usePins(),
    setPin: accountServers.setPin,
  })
