import {
  LISTING_PAGE,
  type LibrarySettings,
  MEDIA_SORTS,
  type MediaItem,
  WATCH_TARGET_KINDS,
  emptyListingMessage,
  isScanning,
  listsShows,
  queueLink,
  showEntryKey,
  watchLink,
} from '@raven/core'
import { classNames } from '@raven/ui'
import { QueryView, type QueryRead } from '@raven/ui/headless'
import { useDeferredValue, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { JumpPicker } from '@/components/JumpPicker/JumpPicker'
import { LibraryToolbar } from '@/components/LibraryToolbar/LibraryToolbar'
import { PlayButtons } from '@/components/PlayButtons/PlayButtons'
import { SelectionBar } from '@/components/SelectionBar/SelectionBar'
import {
  type SelectionEntry,
  SelectionScope,
  mediaEntryOf,
  sourceOf,
} from '@/components/SelectionScope/SelectionScope'
import { Spinner } from '@/components/Spinner/Spinner'
import { api } from '@/lib/api'
import { handled } from '@/lib/handled'
import { readEntries } from '@/lib/listingSlots'
import { SHOW_LEVELS, type ShowLevel } from '@/lib/showLevels'
import { LIBRARY_COPY } from '@/pages/LibraryPage/copy'
import { LibraryListing, LibraryListingSkeleton } from '@/pages/LibraryPage/LibraryViews'
import { type Listing, NOTHING_LISTED, playQueue } from '@/pages/LibraryPage/libraryShape'
import {
  SectionFailed,
  SectionMessage,
  type SectionProps,
} from '@/pages/LibraryPage/sections/sectionParts'
import { useLibraryListing } from '@/pages/LibraryPage/useLibraryListing'
import { dealSeed, useLibraryView } from '@/pages/LibraryPage/useLibraryView'
import styles from '@/pages/LibraryPage/LibraryPage.module.scss'
import { Alert } from '@/components/Alert/Alert'

type SameLayoutProps = { a: LibrarySettings; b: LibrarySettings }

// Whether two settings lay a listing out the same way.
const sameLayout = ({ a, b }: SameLayoutProps): boolean =>
  a.view === b.view && a.sort === b.sort && a.groupBy === b.groupBy

// What the listing holds once read, or nothing while it is on its way or failed.
const listedOf = (listing: QueryRead<Listing>): Listing =>
  !listing.isError && !listing.isPending ? listing.data : NOTHING_LISTED

type EntriesOfProps = { libraryId: number; listing: Listing }

// Every card of the listing read, those in a closed bucket too, with what marking it marks.
const entriesOf = ({ libraryId, listing }: EntriesOfProps): SelectionEntry[] => [
  ...readEntries(listing.shows).map((entry): SelectionEntry => [
    showEntryKey(entry.show),
    [{ kind: WATCH_TARGET_KINDS.item, id: entry.show.id, libraryId }],
  ]),
  ...readEntries(listing.files).map(mediaEntryOf),
]

type DealtProps = {
  libraryId: number
  search: string
  level: ShowLevel
  // What the page lists now: a TV library's seasons come from it.
  listed: Listing
}

/**
 * What Shuffle deals from, read as it is pressed: the listing in a fresh
 * random order, as many as one read holds; seasons, which are read whole,
 * as listed.
 */
const dealtListing = async ({ libraryId, search, level, listed }: DealtProps): Promise<Listing> => {
  if (level === SHOW_LEVELS.seasons) return listed
  const deal = {
    libraryId,
    search,
    sort: MEDIA_SORTS.random,
    seed: dealSeed(),
    offset: 0,
    limit: LISTING_PAGE.most,
  }
  if (level === SHOW_LEVELS.shows) {
    const page = await api.listShowPage(deal)
    return { ...NOTHING_LISTED, shows: page.shows }
  }
  const page = await api.listMediaPage(deal)
  return { ...NOTHING_LISTED, files: page.items }
}

// Whether a listing holds nothing at all.
const isEmptyListing = ({ shows, seasons, files }: Listing): boolean =>
  shows.length === 0 && seasons.length === 0 && files.length === 0

type EmptyMessageProps = {
  name: string
  listed: Listing
  // The files the Not matched tab lists instead.
  leftover: number
  query: string
  isLibraryScanning: boolean
}

// What stands in for a listing with nothing in it: where a TV library's files are while no show is found for any.
const emptyMessage = ({ name, listed, leftover, query, isLibraryScanning }: EmptyMessageProps) => {
  const isEmpty = isEmptyListing(listed)
  if (isEmpty && leftover > 0 && query === '') return LIBRARY_COPY.noShowsMatched(name)
  return emptyListingMessage({ isEmpty, query, isScanning: isLibraryScanning })
}

/**
 * Every video or show in the library, searched, sorted and laid out as it
 * was left, with Play and Shuffle beside the library's name, its tools in
 * the page's place for them, and a strip down the side that jumps through
 * the order. The strip scrolls within this tab's cards.
 */
export const AllSection = ({ library, frame }: SectionProps) => {
  const cards = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const view = useLibraryView({ library })
  const [level, setLevel] = useState<ShowLevel>(SHOW_LEVELS.shows)
  // The listing follows a change of view once it can lay itself out, the old one standing till then.
  const settings = useDeferredValue(view.settings)
  const isChanging = !sameLayout({ a: settings, b: view.settings })
  const isLibraryScanning = isScanning(library.scan)
  /**
   * The strip down the side (`scale`) follows the order: letters for titles,
   * steps of the value sorted by for the rest, none for a random order.
   */
  const { listing, leftover, scale, pageError, readAll } = useLibraryListing({
    libraryId: library.id,
    settings,
    level,
    search: view.query,
    seed: view.seed,
    isScanning: isLibraryScanning,
  })
  const listed = listedOf(listing)
  const queue = playQueue({ settings, listing: listed })
  // A TV library lists its shows unless another level is picked; any other lists its files.
  const shownLevel = listsShows(library.settings.kind) ? level : SHOW_LEVELS.episodes
  const empty = emptyMessage({
    name: library.name,
    listed,
    leftover,
    query: view.query,
    isLibraryScanning,
  })
  const isEmpty = !listing.isError && !listing.isPending && empty !== null

  /**
   * The item rides along in router state, as a card click hands it over, so
   * the player starts without fetching it again.
   */
  const watch = (item: MediaItem | undefined) => {
    if (!item) return
    const link = watchLink({ media: item })
    navigate(link.to, { state: link.state })
  }

  const shuffle = async () => {
    const dealt = await dealtListing({
      libraryId: library.id,
      search: view.query,
      level: shownLevel,
      listed,
    })
    const link = queueLink({ queue: playQueue({ settings, listing: dealt }).shuffled() })
    if (link) navigate(link.to, { state: link.state })
  }

  const source = sourceOf(entriesOf({ libraryId: library.id, listing: listed }))

  return frame({
    play: (
      <PlayButtons
        playable={queue.playable}
        onPlay={() => watch(queue.first())}
        onShuffle={() => handled(shuffle())}
      />
    ),
    tools: (
      <LibraryToolbar
        name={library.name}
        search={view.search}
        settings={view.shown}
        onChange={view.change}
        level={listsShows(library.settings.kind) ? { level, onChange: setLevel } : undefined}
      />
    ),
    children: (
      <SelectionScope
        resolve={source.resolve}
        allKeys={async () =>
          entriesOf({ libraryId: library.id, listing: await readAll() }).map(([key]) => key)
        }
      >
        <div ref={cards} className={classNames([styles.section, !!scale && styles.withJump])}>
          {view.saveError && (
            <Alert className={styles.message}>
              {LIBRARY_COPY.saveFailed(view.saveError.message)}
            </Alert>
          )}

          {scale && !isEmpty && <JumpPicker scale={scale} scope={cards} />}

          {pageError && <SectionFailed error={pageError} />}

          <div className={styles.listing} aria-busy={isChanging}>
            <div className={classNames([styles.listingBody, isChanging && styles.changing])}>
              <QueryView
                query={listing}
                pending={<LibraryListingSkeleton settings={settings} />}
                renderFailed={(error) => <SectionFailed error={error} />}
                empty={{
                  isEmpty: () => empty !== null,
                  shown: empty !== null && <SectionMessage message={empty} />,
                }}
              >
                {({ shows, seasons, files }) => (
                  <LibraryListing
                    settings={settings}
                    level={level}
                    shows={shows}
                    seasons={seasons}
                    files={files}
                    onSortAll={() => handled(readAll())}
                  />
                )}
              </QueryView>
            </div>
            {isChanging && (
              <output className={styles.switching}>
                <Spinner />
                {LIBRARY_COPY.changingView}
              </output>
            )}
          </div>

          <SelectionBar />
        </div>
      </SelectionScope>
    ),
  })
}
