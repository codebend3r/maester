import {
  type FilmographyDepartment,
  ITEM_TYPES,
  type ItemDetails,
  type ItemSummary,
  type MatchItemType,
  type ShowEntry,
  type MediaItem,
  SESSION_KINDS,
  type ViewingSession,
  isMediaItem,
  isMediaList,
  isViewingSession,
} from '@/contract'
import { primaryVersion } from '@/items'
import { toQueryString } from '@/query'
import { type Infer, decoded, isBoolean, object, optional } from '@/schema'

// An address in the app, from its root.
export type AppPath = `/${string}`

// The app's pages that Raven names from outside a page's own links: the desktop menu and links.
export const PAGE_PATHS = {
  settings: '/settings',
  shortcuts: '/shortcuts',
  watch: '/watch',
} as const

// The page that plays a video.
export const watchPageOf = (mediaId: number): AppPath => `${PAGE_PATHS.watch}/${mediaId}`

// A library's page, on its opening tab.
export const libraryPath = (libraryId: number): AppPath => `/libraries/${libraryId}`

type LibraryTabPathProps = { libraryId: number; tab: string }

// One of a library's other tabs, each its own address beneath the library's.
export const libraryTabPath = ({ libraryId, tab }: LibraryTabPathProps): AppPath =>
  `${libraryPath(libraryId)}/${tab}`

// A person's page.
export const personPath = (personId: number): AppPath => `/people/${personId}`

// What a person's page reads from its address: the kind of work its films open on.
export const PERSON_PARAMS = { credits: 'credits' } as const

type PersonWorkPathProps = { personId: number; department: FilmographyDepartment }

// A person's page, its films opening on the work they were pressed for.
export const personWorkPath = ({ personId, department }: PersonWorkPathProps): AppPath =>
  `${personPath(personId)}?${toQueryString({ [PERSON_PARAMS.credits]: department })}`

// An album's page.
export const albumPath = (albumId: number): AppPath => `/albums/${albumId}`

// An artist's page.
export const artistPath = (artistId: number): AppPath => `/artists/${artistId}`

// A playlist's page.
export const playlistPath = (playlistId: number): AppPath => `/playlists/${playlistId}`

// A movie's page.
export const moviePath = (itemId: number): AppPath => `/movies/${itemId}`

// A show's page.
export const showPath = (itemId: number): AppPath => `/shows/${itemId}`

// An episode's page.
export const episodePath = (itemId: number): AppPath => `/episodes/${itemId}`

type SeasonPathProps = { showId: number; season: number }

// A season's page, by its show and number.
export const seasonPath = ({ showId, season }: SeasonPathProps): AppPath =>
  `${showPath(showId)}/seasons/${season}`

// Where an item's page lives, or null for one that has no page of its own.
export const itemPath = (item: ItemSummary): AppPath | null => {
  if (item.type === ITEM_TYPES.movie) return moviePath(item.id)
  if (item.type === ITEM_TYPES.show) return showPath(item.id)
  if (item.type === ITEM_TYPES.episode) return episodePath(item.id)
  return item.show && item.season != null
    ? seasonPath({ showId: item.show.id, season: item.season })
    : null
}

/**
 * The page a playing title's name leads back to: an episode's or a season's
 * show's, else the item's own. Null for an item with no page to go to.
 */
export const titleHomePath = (item: ItemSummary): AppPath | null =>
  item.show == null ? itemPath(item) : showPath(item.show.id)

type TitlePathProps = { type: MatchItemType; itemId: number }

// A movie's or a show's own page, by its item's id alone.
export const titlePath = ({ type, itemId }: TitlePathProps): AppPath =>
  type === ITEM_TYPES.movie ? moviePath(itemId) : showPath(itemId)

type InLibraryProps = {
  page: AppPath
  libraryId: number
  file?: number | null
}

/**
 * `page`, a title's, as library `libraryId` shows it: a movie's or an
 * episode's with only that library's files, so two libraries holding the
 * same movie never mix on its page, and a show's or a season's leading back
 * to that library, never to another that holds it too. `file` names the one
 * Play starts.
 */
export const inLibrary = ({ page, libraryId, file = null }: InLibraryProps): AppPath =>
  `${page}?${toQueryString({
    library: String(libraryId),
    ...(file == null ? {} : { file: String(file) }),
  })}`

type InLibraryIfNamedProps = { page: AppPath; libraryId: number | null }

// `page` in library `libraryId`, or as every library shows it when none is named.
export const inLibraryIfNamed = ({ page, libraryId }: InLibraryIfNamedProps): AppPath =>
  libraryId == null ? page : inLibrary({ page, libraryId })

type ListedShow = Pick<ShowEntry, 'show' | 'libraryId'>

// A listed show's page, in the library listing it, so its page leads back there and plays from there.
export const showEntryPath = (entry: ListedShow): AppPath =>
  inLibraryIfNamed({ page: showPath(entry.show.id), libraryId: entry.libraryId })

type HeldLibraryProps = { details: Pick<ItemDetails, 'libraryPictures'>; named: number | null }

// The library `?library=` names when it holds the title, else null: a stale or foreign one counts as unnamed.
export const heldLibrary = ({ details, named }: HeldLibraryProps): number | null =>
  details.libraryPictures.some((entry) => entry.libraryId === named) ? named : null

// A whole-number id an address's query carries, or null for anything else.
export const queryId = (value: string | null): number | null => {
  const id = Number(value ?? '')
  return value != null && value !== '' && Number.isInteger(id) ? id : null
}

type ShownCardProps = {
  everyCard: readonly MediaItem[]
  chosen: MediaItem | undefined
}

// The card a page shows: the chosen file's, else the movie's own while it has files, else Play's.
const shownCard = ({ everyCard, chosen }: ShownCardProps): string | null => {
  if (chosen) return chosen.card
  if (everyCard.some((version) => version.card == null)) return null
  return primaryVersion(everyCard)?.card ?? null
}

// What a movie's or an episode's page shows of its files.
type LibraryFiles = {
  versions: MediaItem[]
  everyCard: MediaItem[]
  primary: MediaItem
}

type LibraryFilesProps = {
  versions: readonly MediaItem[]
  library: number | null
  file: number | null
}

/**
 * The files a movie's or an episode's page shows, all from one library: the
 * one `?library=` names, else the one holding `?file=`'s file, else the one
 * holding the file Play would start (the one in progress, else the best).
 * A library holding none of the files counts as unnamed. Within it the page
 * is one card's: the card `?file=`'s file sits on, as a split card's link
 * names it, else the movie's own card while any file is still on it, else
 * the card of the file Play would start. `everyCard` is the library's files
 * on every card. `primary` is the file Play starts, `?file=`'s where it is
 * among them; null with no files.
 */
export const libraryFiles = ({
  versions,
  library,
  file,
}: LibraryFilesProps): LibraryFiles | null => {
  const named = versions.some((version) => version.libraryId === library) ? library : null
  const libraryId =
    named ??
    versions.find((version) => version.id === file)?.libraryId ??
    primaryVersion(versions)?.libraryId
  const everyCard = versions.filter((version) => version.libraryId === libraryId)
  const chosen = everyCard.find((version) => version.id === file)
  const card = shownCard({ everyCard, chosen })
  const shown = everyCard.filter((version) => version.card === card)
  const primary = chosen ?? primaryVersion(shown)
  return primary ? { versions: shown, everyCard, primary } : null
}

type EpisodeBackPathProps = {
  item: ItemSummary
  libraryId: number
}

// Where an episode's page leads back to: its season, else its show, else its library, all as that library shows them.
export const episodeBackPath = ({ item, libraryId }: EpisodeBackPathProps): AppPath => {
  if (!item.show) return libraryPath(libraryId)
  const page =
    item.season == null
      ? showPath(item.show.id)
      : seasonPath({ showId: item.show.id, season: item.season })
  return inLibrary({ page, libraryId })
}

/**
 * The session a video plays in when its link names none: an episode rolls
 * on through its show, anything else plays on its own.
 */
export const sessionOf = (media: MediaItem): ViewingSession =>
  media.item?.type === ITEM_TYPES.episode
    ? { kind: SESSION_KINDS.show }
    : { kind: SESSION_KINDS.single }

/**
 * What a link to the player hands over in router state: the video, the
 * session it plays in, and for a queue the videos a shuffle dealt after it.
 * A session that keeps no order of its own (a queue, a shuffle) also carries
 * the videos `played` before this one, oldest first, for Previous to go back
 * through, and a queue dealt from inside the player the session it was
 * `shuffledFrom`, for turning the shuffle off again. A link that starts the
 * video over says so in `isFromStart`, so the player ignores its saved spot.
 */
const isWatchState = object({
  media: isMediaItem,
  session: isViewingSession,
  upNext: isMediaList,
  played: optional(isMediaList),
  shuffledFrom: optional(isViewingSession),
  isFromStart: optional(isBoolean),
})

export type WatchState = Infer<typeof isWatchState>

// A link within the app: the address, and for the player the video handed over in router state.
export type AppLink = { to: AppPath; state?: WatchState }

// A link to the player, which always hands the video over.
export type WatchLink = Required<AppLink>

type WatchLinkProps = {
  media: MediaItem
  session?: ViewingSession
  upNext?: WatchState['upNext']
  played?: WatchState['upNext']
  shuffledFrom?: ViewingSession | null
  // Whether the video plays from the beginning rather than from where it stopped.
  isFromStart?: boolean
}

// How many videos a link remembers as played, so its router state stays small.
const PLAYED_KEPT = 50

/**
 * The link to play a video, with the video riding along in router state so
 * the player starts without fetching it again, and the session it plays in,
 * `sessionOf`'s unless the page names one. A queue's link carries the videos
 * to play after it, and the last `PLAYED_KEPT` it played before it.
 */
export const watchLink = ({
  media,
  session = sessionOf(media),
  upNext = [],
  played = [],
  shuffledFrom = null,
  isFromStart = false,
}: WatchLinkProps): WatchLink => ({
  to: watchPageOf(media.id),
  state: {
    media,
    session,
    upNext,
    ...(played.length > 0 && { played: played.slice(-PLAYED_KEPT) }),
    ...(shuffledFrom !== null && { shuffledFrom }),
    ...(isFromStart && { isFromStart }),
  },
})

type QueueLinkProps = {
  queue: readonly MediaItem[]
}

// The link to play the first of a shuffled `queue`, with the rest after it; null for an empty queue.
export const queueLink = ({ queue }: QueueLinkProps): WatchLink | null => {
  const [media, ...upNext] = queue
  return media ? watchLink({ media, session: { kind: SESSION_KINDS.queue }, upNext }) : null
}

type ReadWatchStateProps = {
  state: unknown
  // null for an address that names no video.
  id: number | null
}

/**
 * What `watchLink` handed over for video `id`; null for a direct visit, a
 * refresh of a link from before, or another video's state.
 */
export const readWatchState = ({ state, id }: ReadWatchStateProps): WatchState | null => {
  const watch = decoded({ guard: isWatchState, value: state })
  return watch !== null && watch.media.id === id ? watch : null
}

// Where a card goes: an item's page, or straight to the player.
export const CARD_DESTINATIONS = { page: 'page', player: 'player' } as const

export type CardDestination =
  | {
      kind: typeof CARD_DESTINATIONS.page
      item: ItemSummary
      path: AppPath
      libraryId: number
      // The file Play starts, named for a card a movie was split onto or one that is a single file's; null otherwise.
      file: number | null
    }
  | { kind: typeof CARD_DESTINATIONS.player; media: MediaItem }

type CardDestinationProps = {
  media: MediaItem
  hasPages: boolean
  // Whether the card stands for this one file, as the hero's does, so its page names it.
  isOneFile?: boolean
}

/**
 * Where a card goes: a matched item's page as the card's library shows it,
 * where the library has pages, or straight to the player for anything else.
 * A card a movie was split onto, or one that is a single file's, names its
 * file, so the page plays that one.
 */
export const cardDestination = ({
  media,
  hasPages,
  isOneFile = false,
}: CardDestinationProps): CardDestination => {
  const path = hasPages && media.item ? itemPath(media.item) : null
  if (path == null || !media.item) return { kind: CARD_DESTINATIONS.player, media }
  return {
    kind: CARD_DESTINATIONS.page,
    item: media.item,
    path,
    libraryId: media.libraryId,
    file: isOneFile || media.variant != null ? media.id : null,
  }
}

// A card's destination as a link: the page's address in its library, or the player's with the video handed over.
export const cardLink = (props: CardDestinationProps): AppLink => {
  const destination = cardDestination(props)
  switch (destination.kind) {
    case CARD_DESTINATIONS.page:
      return {
        to: inLibrary({
          page: destination.path,
          libraryId: destination.libraryId,
          file: destination.file,
        }),
      }
    case CARD_DESTINATIONS.player:
      return watchLink({ media: destination.media })
    default: {
      const unknown: never = destination
      return unknown
    }
  }
}
