import { type ReactNode, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { type LibrarySlotName, useLibrarySlots } from '@/stores/librarySlots'

type LibrarySlotProps = { name: LibrarySlotName; className: string | undefined }

// One of the page's places for what its open tab brings, which the page lays out.
export const LibrarySlot = ({ name, className }: LibrarySlotProps) => {
  const place = useLibrarySlots((state) => state.place)
  // Held, so the place is told once and not on every draw, which would start what it holds afresh.
  const ref = useCallback(
    (element: HTMLDivElement | null) => place({ name, element }),
    [place, name],
  )
  return <div ref={ref} className={className} />
}

type InLibrarySlotProps = { name: LibrarySlotName; children: ReactNode }

/**
 * What a tab draws in one of the page's places. Away from a library's page,
 * as a tab drawn on its own, it stays where it is written.
 */
export const InLibrarySlot = ({ name, children }: InLibrarySlotProps) => {
  const slot = useLibrarySlots((state) => state[name])
  return slot ? createPortal(children, slot) : children
}
