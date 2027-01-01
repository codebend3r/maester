import { type RefObject, useState } from 'react'
import { useMenu } from '@/lib/useMenu'

type UseRowMenuProps = {
  // The button, where the row holds it too.
  button?: RefObject<HTMLButtonElement | null>
}

/**
 * A row's menu, and which side of its button it opens: over it from the lower half of the
 * window, where the list would run off the foot of the page. Read off the button as it is pressed.
 */
export const useRowMenu = ({ button }: UseRowMenuProps = {}) => {
  const menu = useMenu({ button })
  const [isAbove, setAbove] = useState(false)
  const toggle = () => {
    const top = menu.trigger.current?.getBoundingClientRect().top ?? 0
    setAbove(top > window.innerHeight / 2)
    menu.toggle()
  }
  return { ...menu, toggle, isAbove }
}
