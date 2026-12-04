// What a waiting slot hands its element to, so the listing reads its page once it nears the screen.
export type SlotWatch = (element: Element | null) => (() => void) | undefined

type WaitingSlotProps = { at: number; watch: SlotWatch }

/**
 * A place in a listing laid out before its entry is read: where in the
 * listing it sits, and what watches it near the screen. A list draws it as a
 * stand-in at its card's size, so the page is as tall as the whole listing
 * from the start.
 */
export class WaitingSlot {
  readonly at: number
  readonly watch: SlotWatch

  constructor({ at, watch }: WaitingSlotProps) {
    this.at = at
    this.watch = watch
  }
}

// An entry of a listing, or the place of one not read yet.
export type Slotted<T> = T | WaitingSlot

export const isWaitingSlot = (slot: unknown): slot is WaitingSlot => slot instanceof WaitingSlot

// The entries of `slots` that are read, in their order.
export const readEntries = <T>(slots: readonly Slotted<T>[]): T[] =>
  slots.filter((slot): slot is T => !isWaitingSlot(slot))

// How a waiting slot names itself as `data-entry`, so the jump strip lands on it as on a card.
export const slotEntryKey = (at: number): string => `slot:${at}`

// Where in its listing the slot an element stands for sits, from its `data-slot`; null for any other element.
export const slotPlaceOf = (element: Element): number | null => {
  const place = element instanceof HTMLElement ? Number(element.dataset.slot) : Number.NaN
  return Number.isSafeInteger(place) ? place : null
}

/**
 * What a stand-in for a waiting slot carries: the watch, its place and its
 * entry key. Nothing for a stand-in that stands for no slot, as while the
 * listing itself is on its way.
 */
export const slotProps = (slot: WaitingSlot | undefined) =>
  slot === undefined
    ? {}
    : {
        ref: slot.watch,
        'data-slot': slot.at,
        'data-entry': slotEntryKey(slot.at),
        'aria-hidden': true,
      }
