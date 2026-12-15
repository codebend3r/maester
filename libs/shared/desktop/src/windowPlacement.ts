// A window's place on the screen, or a display's work area, as Electron's bounds name them.
export type Rect = { x: number; y: number; width: number; height: number }

// A window's size alone.
export type WindowSize = Pick<Rect, 'width' | 'height'>

// Where a window was last, and the display it was on.
export type SavedBounds = Rect & { displayId: number }

type Display = { id: number; workArea: Rect }

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

// Whether a saved file holds bounds a desktop app wrote.
export const isSavedBounds = (value: unknown): value is SavedBounds =>
  typeof value === 'object' &&
  value !== null &&
  'x' in value &&
  'y' in value &&
  'width' in value &&
  'height' in value &&
  'displayId' in value &&
  isFiniteNumber(value.x) &&
  isFiniteNumber(value.y) &&
  isFiniteNumber(value.width) &&
  isFiniteNumber(value.height) &&
  isFiniteNumber(value.displayId)

// Enough of the window to grab and drag back, so bounds left mostly off screen are not reused.
const MIN_VISIBLE = 64

/**
 * The room the first size leaves around it on a screen smaller than it. Windows reads a
 * transparent window that fills the work area as maximized, so the first window never does.
 */
const FIT_MARGIN = 32

type OverlapProps = { a: Rect; b: Rect }

const overlap = ({ a, b }: OverlapProps): WindowSize => ({
  width: Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x),
  height: Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y),
})

type WithinProps = {
  start: number
  length: number
  area: number
  areaLength: number
}

// Moves a span that fits in the area so it lies wholly inside it.
const within = ({ start, length, area, areaLength }: WithinProps): number =>
  Math.min(Math.max(start, area), area + areaLength - length)

type CentredInProps = { workArea: Rect; size: WindowSize }

// The first size, short of the work area's edges, centred in it.
export const centredIn = ({ workArea, size }: CentredInProps): Rect => {
  const width = Math.min(size.width, workArea.width - 2 * FIT_MARGIN)
  const height = Math.min(size.height, workArea.height - 2 * FIT_MARGIN)
  return {
    x: Math.round(workArea.x + (workArea.width - width) / 2),
    y: Math.round(workArea.y + (workArea.height - height) / 2),
    width,
    height,
  }
}

type PlaceWindowProps = {
  saved: SavedBounds | null
  displays: readonly Display[]
  primary: Pick<Display, 'workArea'>
  // The window's size the first time it opens.
  size: WindowSize
}

/**
 * The window opens where it closed, clamped to its display and moved wholly onto it, or at the
 * first size centred on the main display if that display is gone or too little of it is left there.
 */
export const placeWindow = ({ saved, displays, primary, size }: PlaceWindowProps): Rect => {
  const first = centredIn({ workArea: primary.workArea, size })
  if (saved === null) return first
  const display = displays.find(({ id }) => id === saved.displayId)
  if (display === undefined) return first
  /**
   * Checked after clamping: a window wider than its display shrinks from the right, so
   * the clamped rect, not the saved one, is what has to stay on screen.
   */
  const clamped = {
    x: saved.x,
    y: saved.y,
    width: Math.min(saved.width, display.workArea.width),
    height: Math.min(saved.height, display.workArea.height),
  }
  const visible = overlap({ a: clamped, b: display.workArea })
  if (visible.width < MIN_VISIBLE || visible.height < MIN_VISIBLE) return first
  // A window that overlaps by enough may still sit above the top, its title bar out of reach.
  return {
    ...clamped,
    x: within({
      start: clamped.x,
      length: clamped.width,
      area: display.workArea.x,
      areaLength: display.workArea.width,
    }),
    y: within({
      start: clamped.y,
      length: clamped.height,
      area: display.workArea.y,
      areaLength: display.workArea.height,
    }),
  }
}
