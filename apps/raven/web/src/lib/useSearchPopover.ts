import { type FocusEvent, type KeyboardEvent, useRef, useState } from 'react'
import { KEYS } from '@raven/core'
import type { Search } from '@raven/ui/headless'
import { useOutsidePress } from '@/lib/useOutsidePress'

type UseSearchPopoverProps = { search: Search }

/**
 * Whether what a search box found lies open under it, over the page: while
 * its user is at the box and it asks for something. Escape puts it away
 * until the text changes, and a press elsewhere or the focus leaving until
 * the box is come back to. `box` goes on the element that holds the field
 * and the finds, with `onFocus` and `onBlur`; `onKeyDown` on the field.
 */
export const useSearchPopover = ({ search }: UseSearchPopoverProps) => {
  const box = useRef<HTMLElement>(null)
  const [isAtSearch, setAtSearch] = useState(false)
  // The text the finds were put away on.
  const [dismissed, setDismissed] = useState<{ text: string } | null>(null)
  // Adjusting state during render is React's way to derive this from the previous render.
  if (dismissed !== null && dismissed.text !== search.text) setDismissed(null)
  useOutsidePress({ isActive: isAtSearch, inside: [box], onOutside: () => setAtSearch(false) })
  const isOpen = isAtSearch && search.query !== '' && dismissed === null
  return {
    box,
    isOpen,
    onFocus: () => setAtSearch(true),
    onBlur: (event: FocusEvent<HTMLElement>) => {
      // A press on a button in Safari moves the focus nowhere, which is not leaving.
      const next = event.relatedTarget
      if (next !== null && !event.currentTarget.contains(next)) setAtSearch(false)
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      if (!isOpen || event.key !== KEYS.escape) return
      // Escape puts the finds away and keeps the text, which a search box would clear.
      event.preventDefault()
      setDismissed({ text: search.text })
    },
  }
}
