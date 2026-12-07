import { KEYS } from '@raven/core'
import { useEffect, useId, useRef, useState } from 'react'
import { useOutsidePress } from '@/lib/useOutsidePress'

/**
 * A library's Manage panel on a page too narrow for the rail, where its
 * scans and its other tools wait behind a button: whether it is open, the
 * button and the panel, and its closing on Escape or a press outside the two.
 * The panel stays drawn while shut, so a dialog opened from it stays open.
 */
export const useManagePanel = () => {
  const [isOpen, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLElement>(null)
  const panelId = useId()

  useOutsidePress({ isActive: isOpen, inside: [trigger, panel], onOutside: () => setOpen(false) })

  useEffect(() => {
    if (!isOpen) return undefined
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === KEYS.escape) setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isOpen])

  return { isOpen, toggle: () => setOpen((now) => !now), trigger, panel, panelId }
}
