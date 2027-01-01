import { BREAKPOINTS } from '@/layouts/screenSizes'

/**
 * How a library's controls are laid out under the thumb, by the width the window has, so nothing
 * ever scrolls sideways: its pages as a rail down the left of a wide screen (an iPad held
 * sideways), as pills that wrap on a medium one (an iPad upright or sharing the screen), and as
 * one picker on a phone, where the sort and the view fold into an icon each.
 */
export const LIBRARY_LAYOUTS = { rail: 'rail', pills: 'pills', picker: 'picker' } as const

export type LibraryLayout = (typeof LIBRARY_LAYOUTS)[keyof typeof LIBRARY_LAYOUTS]

// The narrowest window that lays the pages out as pills: Android's medium window, 600 points.
export const PILLS_FROM = 600

// The layout a window `width` points wide gets: the rail from the web's 64rem.
export const libraryLayoutOf = (width: number): LibraryLayout => {
  if (width >= BREAKPOINTS.wide) return LIBRARY_LAYOUTS.rail
  return width >= PILLS_FROM ? LIBRARY_LAYOUTS.pills : LIBRARY_LAYOUTS.picker
}

type EqualWidthOfProps = { room: number; columns: number; gap: number }

// How wide each of `columns` equal parts stands across `room`.
export const equalWidthOf = ({ room, columns, gap }: EqualWidthOfProps): number =>
  Math.floor((room - gap * (columns - 1)) / columns)

type PillColumnsOfProps = { room: number; least: number; gap: number }

// How many pills stand across a row, and how wide each is.
type PillColumns = { columns: number; width: number }

// How many equal pills fit across `room`, each at least `least` wide, and how wide each then stands.
export const pillColumnsOf = ({ room, least, gap }: PillColumnsOfProps): PillColumns => {
  const columns = Math.max(1, Math.floor((room + gap) / (least + gap)))
  return { columns, width: equalWidthOf({ room, columns, gap }) }
}
