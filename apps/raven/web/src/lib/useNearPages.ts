import { listingPageOf } from '@raven/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { type SlotWatch, slotPlaceOf } from '@/lib/listingSlots'
import { NEAR_SCREEN } from '@/lib/useOnScreen'

// The pages a listing has had near the screen, for the listing named `key`.
type Near = { key: string; pages: ReadonlySet<number> }

type UseNearPagesProps = {
  // Names the listing: a new search, sort or deal starts again with no page near.
  listingKey: string
}

type NearPages = {
  // Given to every waiting slot's stand-in, so its page reads once the stand-in nears the screen.
  watch: SlotWatch
  // The pages that have come within a screen of it: each stays once it has, so what it read stays read.
  pages: ReadonlySet<number>
}

const NONE: ReadonlySet<number> = new Set()

/**
 * Which pages of a listing have neared the screen, as the stand-ins of the
 * slots not read yet tell it. One observer watches every stand-in, a page
 * being as tall as many screens, so whichever of its slots shows asks for
 * it. A new listing (`listingKey`) watches every stand-in again from none.
 */
export const useNearPages = ({ listingKey }: UseNearPagesProps): NearPages => {
  const [near, setNear] = useState<Near>({ key: listingKey, pages: NONE })
  // What the stand-ins hand over as they mount, and the observer of the listing on show.
  const watched = useRef(new Set<Element>())
  const observer = useRef<IntersectionObserver | null>(null)

  const watch = useCallback<SlotWatch>((element) => {
    if (element === null) return undefined
    watched.current.add(element)
    observer.current?.observe(element)
    return () => {
      watched.current.delete(element)
      observer.current?.unobserve(element)
    }
  }, [])

  useEffect(() => {
    const watching = new IntersectionObserver(
      (entries) => {
        const pages = entries
          .filter((entry) => entry.isIntersecting)
          .flatMap((entry) => slotPlaceOf(entry.target) ?? [])
          .map(listingPageOf)
        if (pages.length === 0) return
        setNear((current) => {
          const before = current.key === listingKey ? current.pages : NONE
          if (pages.every((page) => before.has(page))) return current
          return { key: listingKey, pages: new Set([...before, ...pages]) }
        })
      },
      { rootMargin: NEAR_SCREEN },
    )
    observer.current = watching
    watched.current.forEach((element) => watching.observe(element))
    return () => {
      watching.disconnect()
      if (observer.current === watching) observer.current = null
    }
  }, [listingKey])

  return { watch, pages: near.key === listingKey ? near.pages : NONE }
}
