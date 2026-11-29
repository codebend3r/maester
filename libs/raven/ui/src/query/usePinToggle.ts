import { PINS_CAP, type ServerId, pinnedIdsOn, pinsToggled } from '@raven/core'
import { type PinsReader, type SetPins, usePinsWrite } from '@/query/usePinsWrite'

/** Whether a library is pinned, whether the account's pins are full, and the way to pin or unpin it. */
export type PinToggle = { isPinned: boolean; isFull: boolean; toggle: () => void }

type UsePinToggleProps = PinsReader & {
  /** The id of the server the library is on; null for one too old to say it, which no pin can name. */
  serverId: ServerId | null
  libraryId: number
  setPins: SetPins
}

/**
 * Pin as a toggle for one library, kept in the account's database for its server and library;
 * a new pin goes last. It shows at once and goes back if the database refuses it. Past
 * `PINS_CAP` pins an unpinned library cannot be pinned. Null where the account cannot pin: no
 * one signed in, a server with no id, or pins not read yet, which a press would write over.
 */
export const usePinToggle = ({
  client,
  userId,
  serverId,
  libraryId,
  setPins,
}: UsePinToggleProps): PinToggle | null => {
  const { held, mutate } = usePinsWrite({ client, userId, setPins })
  if (userId === null || serverId === null || held === undefined) return null
  const isPinned = pinnedIdsOn({ pins: held, serverId }).includes(libraryId)
  return {
    isPinned,
    isFull: !isPinned && held.length >= PINS_CAP,
    toggle: () =>
      mutate(
        pinsToggled({
          pins: held,
          serverId,
          libraryId,
          shouldPin: !isPinned,
          pinnedAt: new Date().toISOString(),
        }),
      ),
  }
}
