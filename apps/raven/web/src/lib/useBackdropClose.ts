import { type RefObject, useEffect } from 'react'

// The event a press on the backdrop arrives as.
const BACKDROP_EVENTS = { press: 'pointerdown' } as const

/**
 * Closes a modal dialog on a fresh press on its backdrop. The finger that opened it lifting off
 * sends no press, so a long press does not close what it opened.
 */
export const useBackdropClose = (dialog: RefObject<HTMLDialogElement | null>) => {
  useEffect(() => {
    const frame = dialog.current
    if (frame === null) return undefined
    const onPointerDown = (event: PointerEvent) => {
      if (event.target === frame) frame.close()
    }
    frame.addEventListener(BACKDROP_EVENTS.press, onPointerDown)
    return () => frame.removeEventListener(BACKDROP_EVENTS.press, onPointerDown)
  }, [dialog])
}
