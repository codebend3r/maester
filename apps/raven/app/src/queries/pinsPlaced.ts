import type { LibraryPin, PinRef } from '@raven/core'

type IsSamePinProps = { pin: PinRef; ref: PinRef }

const isSamePin = ({ pin, ref }: IsSamePinProps): boolean =>
  pin.serverId === ref.serverId && pin.libraryId === ref.libraryId

// Where a pin is dropped: the pin it lands before, or null for the end of the list.
export type PinPlacement = { pin: PinRef; before: PinRef | null }

type PinsPlacedProps = PinPlacement & { pins: readonly LibraryPin[] }

/**
 * The account's pins with one taken from its place and put before another, or last. The list as
 * it was when the pin, or the one it lands before, is not in it.
 */
export const pinsPlaced = ({ pins, pin, before }: PinsPlacedProps): LibraryPin[] => {
  const moving = pins.find((held) => isSamePin({ pin: held, ref: pin }))
  if (moving === undefined) return [...pins]
  const others = pins.filter((held) => held !== moving)
  if (before === null) return [...others, moving]
  const place = others.findIndex((held) => isSamePin({ pin: held, ref: before }))
  return place < 0 ? [...pins] : others.toSpliced(place, 0, moving)
}
