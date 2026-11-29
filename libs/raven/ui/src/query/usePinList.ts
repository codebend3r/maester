import { hashKey, useMutation, useQueryClient } from '@tanstack/react-query'
import { type LibraryPin, type PinRef, pinsSwapped } from '@raven/core'
import { afterPins } from '@/query/invalidate'
import { mutationKeys } from '@/query/queryClient'
import { type PinsReader, type SetPins, usePinsWrite } from '@/query/usePinsWrite'

/** The account's whole list after a change, from the list before it. */
type PinsChange = (pins: readonly LibraryPin[]) => LibraryPin[]

/** A pin and the one shown beside it that it moves past. */
type PinSwap = { pin: PinRef; past: PinRef }

/** What an account can do to its list of pins, and why the last change was refused. */
export type PinList = {
  /** Moves a pin past the one shown beside it. */
  move: (swap: PinSwap) => void
  unpin: (pin: PinRef) => void
  /** Puts the account back on the owner's pins, which it then follows. */
  reset: () => void
  isResetting: boolean
  failure: Error | null
}

type UsePinListProps = PinsReader & {
  setPins: SetPins
  resetPins: () => Promise<unknown>
}

/**
 * The account's pins as a list it orders: move one past the one beside it, unpin one, or go back to the
 * owner's. A member's first change makes the list its own, which the owner's changes no longer
 * reach; the owner's list is everyone's default, so the owner's changes reach every account that
 * follows it.
 */
export const usePinList = ({ client, userId, setPins, resetPins }: UsePinListProps): PinList => {
  const queryClient = useQueryClient()
  const { held, mutate, failure } = usePinsWrite({ client, userId, setPins })
  // Nothing writes before the pins are read: a list built from none would replace them all.
  const change = (build: PinsChange) => held !== undefined && mutate(build(held))
  // Queued behind any write still on its way, so a reset never lands under an older list.
  const reset = useMutation({
    mutationKey: mutationKeys.pin,
    scope: { id: hashKey(mutationKeys.pin) },
    mutationFn: resetPins,
    onSettled: () => afterPins(queryClient),
  })
  return {
    move: ({ pin, past }) => change((pins) => pinsSwapped({ pins, first: pin, second: past })),
    unpin: ({ serverId, libraryId }) =>
      change((pins) =>
        pins.filter((pin) => pin.serverId !== serverId || pin.libraryId !== libraryId),
      ),
    reset: () => reset.mutate(),
    isResetting: reset.isPending,
    failure: failure ?? reset.error,
  }
}
