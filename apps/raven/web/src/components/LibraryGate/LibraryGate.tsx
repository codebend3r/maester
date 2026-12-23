import { useQuery } from '@tanstack/react-query'
import { type Library, routeState } from '@raven/core'
import {
  KeyedView,
  LIBRARY_LOCK_STATES,
  type LibraryLock,
  type ViewOf,
  type ViewsOf,
} from '@raven/ui/headless'
import type { ReactNode } from 'react'
import { LockedLibrary } from '@/components/LockedLibrary/LockedLibrary'
import { RouteView } from '@/components/RouteState/RouteState'
import { useLibraryLock } from '@/lib/libraryLock'
import { libraryQuery } from '@/lib/queries'
import { useRouteId } from '@/lib/routeQuery'

type OpenLibraryProps = { library: Library; children: (library: Library) => ReactNode }

const OpenLibrary = ({ library, children }: OpenLibraryProps) => children(library)

// Nothing, while the browser checks whether the library is locked to it.
const CheckingLock = () => null

type LockViewsProps = {
  [LIBRARY_LOCK_STATES.checking]: Record<never, never>
  [LIBRARY_LOCK_STATES.shut]: Parameters<typeof LockedLibrary>[0]
  [LIBRARY_LOCK_STATES.open]: OpenLibraryProps
}

const LOCK_VIEWS = {
  [LIBRARY_LOCK_STATES.checking]: CheckingLock,
  [LIBRARY_LOCK_STATES.shut]: LockedLibrary,
  [LIBRARY_LOCK_STATES.open]: OpenLibrary,
} as const satisfies ViewsOf<LockViewsProps>

type LockViewOfProps = OpenLibraryProps & { lock: LibraryLock }

// The library waiting on its lock, locked, or open to what the page shows of it.
const lockViewOf = ({ library, lock, children }: LockViewOfProps): ViewOf<LockViewsProps> => {
  switch (lock.state) {
    case LIBRARY_LOCK_STATES.checking:
      return { key: LIBRARY_LOCK_STATES.checking, props: {} }
    case LIBRARY_LOCK_STATES.shut:
      return { key: LIBRARY_LOCK_STATES.shut, props: { available: lock.canUnlock } }
    case LIBRARY_LOCK_STATES.open:
      return { key: LIBRARY_LOCK_STATES.open, props: { library, children } }
    default: {
      const unknown: never = lock
      return unknown
    }
  }
}

type LibraryGateProps = {
  // What the page shows, as its loading and missing states name it.
  noun: string
  // Its shape in grey, while its library is read.
  shape: ReactNode
  children: (library: Library) => ReactNode
}

/**
 * A page under the library its address names in `:id`: the library on its way, missing or failing,
 * the lock of one still locked to this browser, which waits for the PIN as the library's own page
 * does, else what `children` makes of the library.
 */
export const LibraryGate = ({ noun, shape, children }: LibraryGateProps) => {
  const libraryId = useRouteId()
  const library = useQuery(libraryQuery(libraryId))
  const lock = useLibraryLock(library.data)
  return (
    <RouteView page={routeState({ id: libraryId, query: library })} noun={noun} shape={shape}>
      {(shown) => (
        <KeyedView<LockViewsProps>
          views={LOCK_VIEWS}
          view={lockViewOf({ library: shown, lock, children })}
        />
      )}
    </RouteView>
  )
}
