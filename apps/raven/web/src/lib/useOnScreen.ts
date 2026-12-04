import { useEffect, useState } from 'react'

type OnScreen = {
  // Give it to the element to watch.
  ref: (element: Element | null) => void
  isOnScreen: boolean
}

/**
 * Whether an element is on the screen, or within `margin` of it, as a list
 * that reads more on scrolling asks before its end shows.
 */
export const useOnScreen = (margin: string): OnScreen => {
  const [element, setElement] = useState<Element | null>(null)
  const [isOnScreen, setIsOnScreen] = useState(false)
  useEffect(() => {
    if (element === null) return undefined
    const observer = new IntersectionObserver(
      (entries) => setIsOnScreen(entries.some((entry) => entry.isIntersecting)),
      { rootMargin: margin },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [element, margin])
  return { ref: setElement, isOnScreen }
}

type SeenOnScreen = {
  // Give it to the element to watch.
  ref: (element: Element | null) => void
  hasBeenNear: boolean
}

/**
 * Whether an element has come within `margin` of the screen since it was drawn: true from then
 * on, so what it read on the way in stays read when it scrolls back out. A part of a page asks
 * the server for nothing until it is, so a page reads only what is on its screen.
 */
export const useSeenOnScreen = (margin: string): SeenOnScreen => {
  const { ref, isOnScreen } = useOnScreen(margin)
  const [hasBeenNear, setHasBeenNear] = useState(false)
  if (isOnScreen && !hasBeenNear) setHasBeenNear(true)
  return { ref, hasBeenNear: hasBeenNear || isOnScreen }
}

// How far ahead of the screen a part of a page starts reading: one screen, so a steady scroll finds it read.
export const NEAR_SCREEN = '100% 0px'
