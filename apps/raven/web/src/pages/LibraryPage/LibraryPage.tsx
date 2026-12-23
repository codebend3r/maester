import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type Library, routeState } from '@raven/core'
import { type ReactNode, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { Navigate, useParams } from 'react-router-dom'
import { BUTTON_TONES, Button, classNames } from '@raven/ui'
import {
  KeyedView,
  LIBRARY_LOCK_STATES,
  type LibraryLock,
  type ViewOf,
  type ViewsOf,
} from '@raven/ui/headless'
import {
  LIBRARY_ACTION_LAYOUTS,
  LibraryActionErrors,
  LibraryActions,
  useLibraryActions,
} from '@/components/LibraryActions/LibraryActions'
import { BackButton } from '@/components/BackButton/BackButton'
import { LockedLibrary } from '@/components/LockedLibrary/LockedLibrary'
import { MediaGridSkeleton } from '@/components/MediaGrid/MediaGrid'
import { RouteView } from '@/components/RouteState/RouteState'
import { Bone } from '@/components/Skeleton/Skeleton'
import { api } from '@/lib/api'
import { libraryPollDelay } from '@/lib/libraryPolling'
import { useLibraryLock } from '@/lib/libraryLock'
import { librariesQuery, libraryQuery } from '@/lib/queries'
import { APP_PATHS } from '@/lib/appPaths'
import { usePictureMemory } from '@/stores/pictureMemory'
import { COMMON_COPY } from '@/lib/copy'
import { useRouteId } from '@/lib/routeQuery'
import { LIBRARY_COPY } from '@/pages/LibraryPage/copy'
import { LibraryHeader } from '@/pages/LibraryPage/LibraryHeader'
import { LibraryTabs } from '@/pages/LibraryPage/LibraryTabs'
import { SectionView } from '@/pages/LibraryPage/SectionViews'
import {
  type LibrarySection,
  SECTIONS,
  hasSection,
  openingSection,
  sectionFrom,
  sectionPath,
} from '@/pages/LibraryPage/librarySections'
import { useManagePanel } from '@/pages/LibraryPage/useManagePanel'
import type { SectionFrame, SectionFrameParts } from '@/pages/LibraryPage/sections/sectionParts'
import { NotFoundPage } from '@/pages/NotFoundPage/NotFoundPage'
import styles from '@/pages/LibraryPage/LibraryPage.module.scss'
import { useShownLibraryCardSize } from '@/stores/cardSize'

const LIBRARY_VIEW_KEYS = {
  checking: 'checking',
  locked: 'locked',
  missing: 'missing',
  elsewhere: 'elsewhere',
  open: 'open',
} as const

type OpenLibraryProps = {
  library: Library
  section: LibrarySection
  titleId: string
  actions: ReturnType<typeof useLibraryActions>
}

// Locking the library again, which every read then follows, and what was remembered of its pictures goes.
const useRelock = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: api.lock,
    onSuccess: () => {
      usePictureMemory.getState().forget()
      return queryClient.invalidateQueries()
    },
  })
}

type InPlaceProps = { place: HTMLElement | null; part: ReactNode }

type FramePlaces = Record<keyof Omit<SectionFrameParts, 'children'>, HTMLElement | null>

// A part of a tab drawn into one of the page's places, once the page has put that place down.
const inPlace = ({ place, part }: InPlaceProps) => place && createPortal(part, place)

/**
 * The library open at one of its tabs: its header, with the page's place for
 * the tab's Play and Shuffle beside the name, then a rail holding its tabs and,
 * under Library, what can be done to it (its history, Quick scan, Full scan,
 * Update ratings, Match again, Edit, and Lock once open), beside the page's
 * place for the tab's tools over its cards. The page stays put as the tabs
 * change, so the tab pressed keeps the focus; only the tab draws afresh, its
 * Play and Shuffle and its tools into the page's places for them.
 */
const OpenLibrary = ({ library, section, titleId, actions }: OpenLibraryProps) => {
  const relock = useRelock()
  const manage = useManagePanel()
  const { isOpen: isManaging, panel, panelId } = manage
  const [play, setPlay] = useState<HTMLElement | null>(null)
  const [tools, setTools] = useState<HTMLElement | null>(null)
  const places: FramePlaces = { play, tools }
  const frame: SectionFrame = (parts) => (
    <>
      {inPlace({ place: places.play, part: parts.play })}
      {inPlace({ place: places.tools, part: parts.tools })}
      {parts.children}
    </>
  )
  return (
    <section className={styles.page} aria-labelledby={titleId}>
      <LibraryHeader titleId={titleId} library={library} manage={manage} playPlace={setPlay} />

      <div className={styles.body}>
        <div className={styles.rail}>
          <LibraryTabs library={library} current={section} />
          <section
            ref={panel}
            id={panelId}
            className={classNames([styles.jobs, isManaging && styles.jobsOpen])}
            aria-label={LIBRARY_COPY.libraryTools}
          >
            <p className={styles.railLabel} aria-hidden="true">
              {LIBRARY_COPY.libraryTools}
            </p>
            <LibraryActions
              library={library}
              isShut={false}
              actions={actions}
              layout={LIBRARY_ACTION_LAYOUTS.list}
              trail={
                library.settings.locked && (
                  <Button
                    tone={BUTTON_TONES.ghost}
                    icon="lock"
                    disabled={relock.isPending}
                    title={LIBRARY_COPY.lockTitle}
                    onClick={() => relock.mutate()}
                  >
                    {LIBRARY_COPY.lock}
                  </Button>
                )
              }
            />
          </section>
        </div>

        <div ref={setTools} className={styles.tools} />

        <div className={styles.main}>
          <LibraryActionErrors actions={actions} className={styles.message} />
          <section className={styles.section} aria-label={SECTIONS[section].label}>
            {/* Keyed by its library and tab, so moving to another starts its body, and its drawn cards, afresh. */}
            <SectionView
              key={`${library.id}:${section}`}
              library={library}
              section={section}
              frame={frame}
            />
          </section>
        </div>
      </div>
    </section>
  )
}

type ToSectionProps = { to: string }

// Away from a tab the library's type does not have.
const ToSection = ({ to }: ToSectionProps) => <Navigate to={to} replace />

type LibraryViewsProps = {
  [LIBRARY_VIEW_KEYS.checking]: Record<never, never>
  [LIBRARY_VIEW_KEYS.locked]: LockedLibraryPageProps
  [LIBRARY_VIEW_KEYS.missing]: Record<never, never>
  [LIBRARY_VIEW_KEYS.elsewhere]: ToSectionProps
  [LIBRARY_VIEW_KEYS.open]: OpenLibraryProps
}

// The page before anything of its library is known: the way back, its title and counts, its tabs, and a grid of cards.
const LibrarySkeleton = () => (
  <>
    <Bone shape="button" />
    <Bone shape="title" width="half" />
    <Bone shape="text" width="short" />
    <Bone shape="text" width="most" />
    <MediaGridSkeleton />
  </>
)

type LockedLibraryPageProps = { available: boolean }

// A locked library: the way back and the lock, and nothing of the library itself.
const LockedLibraryPage = ({ available }: LockedLibraryPageProps) => (
  <section className={styles.lockedPage}>
    <BackButton
      fallback={{ to: APP_PATHS.libraries, label: COMMON_COPY.libraries }}
      className={styles.ways}
    />
    <LockedLibrary available={available} className={styles.lock} />
  </section>
)

const LIBRARY_VIEWS = {
  [LIBRARY_VIEW_KEYS.checking]: LibrarySkeleton,
  [LIBRARY_VIEW_KEYS.locked]: LockedLibraryPage,
  [LIBRARY_VIEW_KEYS.missing]: NotFoundPage,
  [LIBRARY_VIEW_KEYS.elsewhere]: ToSection,
  [LIBRARY_VIEW_KEYS.open]: OpenLibrary,
} as const satisfies ViewsOf<LibraryViewsProps>

type LibraryViewOfProps = Omit<OpenLibraryProps, 'section'> & {
  section: LibrarySection | null
  lock: LibraryLock
}

// Which view the library shows: its lock, no such tab, a tab its type has not, or the tab.
const libraryViewOf = ({
  library,
  section,
  lock,
  ...rest
}: LibraryViewOfProps): ViewOf<LibraryViewsProps> => {
  // Nothing of a locked library shows until it is open: not its name, its counts or its tools.
  if (lock.state === LIBRARY_LOCK_STATES.checking) {
    return { key: LIBRARY_VIEW_KEYS.checking, props: {} }
  }
  if (lock.state === LIBRARY_LOCK_STATES.shut) {
    return { key: LIBRARY_VIEW_KEYS.locked, props: { available: lock.canUnlock } }
  }
  if (section == null) return { key: LIBRARY_VIEW_KEYS.missing, props: {} }
  const { kind } = library.settings
  if (!hasSection({ kind, section }))
    return {
      key: LIBRARY_VIEW_KEYS.elsewhere,
      props: { to: sectionPath({ libraryId: library.id, section: openingSection(kind) }) },
    }
  return { key: LIBRARY_VIEW_KEYS.open, props: { library, section, ...rest } }
}

type LibraryViewProps = { library: Library; param: string | undefined }

// The page once its library is known, open at one of its tabs.
const LibraryView = ({ library, param }: LibraryViewProps) => {
  const titleId = useId()
  const section = sectionFrom({ param, kind: library.settings.kind })
  // A locked library's videos are not asked for until this browser has the PIN.
  const lock = useLibraryLock(library)
  const actions = useLibraryActions(library)
  return (
    <KeyedView<LibraryViewsProps>
      views={LIBRARY_VIEWS}
      view={libraryViewOf({ library, section, titleId, lock, actions })}
    />
  )
}

/**
 * `/libraries/:id`: a library's videos or shows, searched, sorted and laid
 * out as it was left, with its other tabs at `/libraries/:id/:section`. A
 * tab the library's type does not have, as after a change of type, opens All.
 * The libraries list the side menu reads already holds this one, so the
 * page opens on that while the library itself is read.
 */
export const LibraryPage = () => {
  const queryClient = useQueryClient()
  const libraryId = useRouteId()
  useShownLibraryCardSize(libraryId)
  const param = useParams().section
  const library = useQuery({
    ...libraryQuery(libraryId),
    placeholderData: () =>
      queryClient.getQueryData(librariesQuery.queryKey)?.find((entry) => entry.id === libraryId),
    refetchInterval: (current) =>
      libraryPollDelay({ libraries: current.state.data ? [current.state.data] : [] }),
  })
  const page = routeState({ id: libraryId, query: library })
  return (
    <RouteView page={page} noun={LIBRARY_COPY.noun} shape={<LibrarySkeleton />}>
      {(read) => <LibraryView library={read} param={param} />}
    </RouteView>
  )
}
