import { useEffect, useState } from 'react'

type ScreenfulCountProps = {
  /** How many to draw before the list can be measured, and where it never can be. */
  fallback: number
}

type ScreenfulCount = {
  /** The ref callback for the grid that holds the stand-ins. */
  holdList: (list: HTMLElement | null) => void
  count: number
}

/** One row past the window's bottom, so the toolbar above settling after the list is measured still leaves it full. */
const SLACK_ROWS = 1

/** A length the browser resolved, in pixels; nothing for one it left as a keyword. */
const pixelsOf = (length: string): number => {
  const pixels = Number.parseFloat(length)
  return Number.isFinite(pixels) ? pixels : 0
}

/**
 * How many stand-ins fill the window from the list's top down: its columns, which the browser
 * resolves to one length per track, times the rows of the first one's height that fit. Nothing
 * while the list has no laid out child to measure.
 */
const countFor = (list: HTMLElement): number | null => {
  const rowHeight = list.firstElementChild?.getBoundingClientRect().height ?? 0
  if (rowHeight <= 0) return null
  const style = getComputedStyle(list)
  const columns = style.gridTemplateColumns.split(' ').filter((track) => pixelsOf(track) > 0).length
  if (columns === 0) return null
  const gap = pixelsOf(style.rowGap)
  const room = window.innerHeight - list.getBoundingClientRect().top
  const rows = Math.max(1, Math.ceil((room + gap) / (rowHeight + gap)))
  return columns * (rows + SLACK_ROWS)
}

/**
 * How many stand-ins a loading grid draws so they fill the page down to the window's bottom,
 * whatever its width and height: `fallback` first, then as many as the measured grid takes,
 * again whenever the window is resized.
 */
export const useScreenfulCount = ({ fallback }: ScreenfulCountProps): ScreenfulCount => {
  const [list, setList] = useState<HTMLElement | null>(null)
  const [count, setCount] = useState(fallback)

  useEffect(() => {
    if (list === null) return undefined
    const measure = () => setCount(countFor(list) ?? fallback)
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [list, fallback])

  return { holdList: setList, count }
}
