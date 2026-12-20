import { libraryPath } from '@raven/core'
import { isShortcut } from '@raven/ui'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { type PinnedLibrary, followPin } from '@/lib/pins'

/**
 * The keys that open the first pinned libraries, in the side menu's order:
 * plain digits, since Cmd or Ctrl with a digit switches the browser's tabs,
 * and the player, whose digits seek, leaves the frame behind.
 */
export const PINNED_KEYS = ['1', '2', '3', '4'] as const

type PinnedKeyOfProps = { index: number }

// The key that opens the pin at `index` in the side menu, or undefined past the last that has one.
export const pinnedKeyOf = ({ index }: PinnedKeyOfProps): string | undefined => PINNED_KEYS[index]

/**
 * Opens the side menu's first four pinned libraries with 1 to 4 anywhere in
 * the frame, as a click on the pin would: one on another server switches to
 * it first. A key with no pin behind it is left to the page.
 */
export const usePinnedShortcuts = (pinned: readonly PinnedLibrary[]): void => {
  const navigate = useNavigate()
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const entry = pinned[PINNED_KEYS.findIndex((key) => isShortcut({ event, key }))]
      if (!entry) return
      event.preventDefault()
      followPin(entry)
      navigate(libraryPath(entry.library.id))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pinned, navigate])
}
