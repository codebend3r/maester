// Frames in a row the card has to stay put before the hold lets go.
const STILL_FRAMES = 3
// The longest a hold lasts, about three seconds, so one can never run on.
const MOST_FRAMES = 180
// What a viewer scrolls with. Any of it ends a hold, which never fights them.
const VIEWER_INPUT = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const

type Hold = {
  frames: number
  still: number
}

type HoldInPlaceProps = {
  card: Element
  top: number
}

/**
 * Keeps `card` `top` px from the top of the screen while the cards around
 * it are drawn. A grid skips its offscreen cards (`content-visibility`),
 * each standing in at an estimate of its height until drawn, so drawing
 * those above a card moves it. Each frame scrolls it back, until it has held
 * still a few frames, or the viewer scrolls. What it returns stops it
 * sooner.
 */
export const holdInPlace = ({ card, top }: HoldInPlaceProps): (() => void) => {
  const viewer = new AbortController()
  VIEWER_INPUT.forEach((type) =>
    window.addEventListener(type, () => viewer.abort(), { passive: true, signal: viewer.signal }),
  )

  const step = (hold: Hold): void => {
    const isDone =
      viewer.signal.aborted ||
      !card.isConnected ||
      hold.still >= STILL_FRAMES ||
      hold.frames >= MOST_FRAMES
    if (isDone) {
      viewer.abort()
      return
    }
    const before = window.scrollY
    const off = card.getBoundingClientRect().top - top
    if (Math.abs(off) >= 1) window.scrollBy({ top: off, behavior: 'instant' })
    const after = window.scrollY
    window.requestAnimationFrame(() =>
      step({ frames: hold.frames + 1, still: after === before ? hold.still + 1 : 0 }),
    )
  }

  window.requestAnimationFrame(() => step({ frames: 0, still: 0 }))
  return () => viewer.abort()
}
