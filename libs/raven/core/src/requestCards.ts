import {
  type FoundTitle,
  type TitleRequest,
  type TitleRequests,
  type Upcoming,
  type UpcomingPage,
  type UpcomingShelf,
  type UpcomingTitle,
  requestKeyOf,
  uniqueUpcomingTitles,
} from '@/contract'
import { REQUESTS_COPY } from '@/requestsCopy'
import {
  REQUESTS_SHELF_KINDS,
  REQUESTS_SHELF_ORDER,
  requestStandingLabelOf,
  shelfTitlesOf,
  upcomingNotesOf,
} from '@/requestsPage'
import {
  SHOWN_STATUSES,
  type ShownStatus,
  isLibraryRequest,
  requestOf,
  shownStatusOf,
} from '@/titleRequests'

// The keys of the titles a downloader holds already, though nobody asked through Raven.
export type HeldTitles = ReadonlySet<string>

/**
 * How a request is going, which colours the dot before its words: well, waiting for a copy that
 * could not be found yet, or neither.
 */
export const STANDING_TONES = { good: 'good', waiting: 'waiting', quiet: 'quiet' } as const

export type StandingTone = (typeof STANDING_TONES)[keyof typeof STANDING_TONES]

// Where a title's request stands on its card: "Searching".
export type CardStanding = { label: string; tone: StandingTone }

const STATUS_TONES = {
  [SHOWN_STATUSES.searching]: STANDING_TONES.quiet,
  [SHOWN_STATUSES.notDownloadable]: STANDING_TONES.waiting,
  [SHOWN_STATUSES.awaitingRelease]: STANDING_TONES.quiet,
  [SHOWN_STATUSES.willDownload]: STANDING_TONES.good,
  [SHOWN_STATUSES.downloading]: STANDING_TONES.good,
  [SHOWN_STATUSES.downloaded]: STANDING_TONES.good,
} as const satisfies Record<ShownStatus, StandingTone>

// Where a request stands on a shelf's or the search's card: how far its download got.
export const statusStandingOf = (status: ShownStatus): CardStanding => ({
  label: REQUESTS_COPY.statuses[status].label,
  tone: STATUS_TONES[status],
})

// Where a request stands on its own card, on My requests: in a library, or how far its download got.
export const requestCardStandingOf = (request: TitleRequest): CardStanding => ({
  label: requestStandingLabelOf(request),
  tone: isLibraryRequest(request) ? STANDING_TONES.good : STATUS_TONES[shownStatusOf(request)],
})

/**
 * A title on Requests as every Raven's card says it: its name, its TMDB poster path, the day it
 * comes out and its scores, all in `title`, its notes, where its request stands and whether it wears
 * the green check; each app draws it, and opens the title's own page, its way.
 */
export type RequestTitleCard = {
  // Unique on the page: the card's place and the title's key.
  key: string
  title: UpcomingTitle
  // What it says in words under its day and its scores: its kind, only where movies and shows sit together.
  notes: string[]
  // Where its request stands; null while nobody asked through Raven.
  standing: CardStanding | null
  isRequested: boolean
}

type RequestTitleCardOfProps = {
  title: UpcomingTitle
  // Where the card sits, which keeps its key apart from the same title's elsewhere: a shelf, or the search.
  place: string
  // Whether the card names its kind: only where movies and shows sit together.
  isKindShown: boolean
  list: TitleRequests | undefined
  held: HeldTitles
}

/**
 * A title out lately or still to come, or one a search found: its kind where movies and shows sit
 * together, and where its request stands. A title requested through Raven, or that its Sonarr or
 * Radarr holds already, wears the green check.
 */
const requestTitleCardOf = ({
  title,
  place,
  isKindShown,
  list,
  held,
}: RequestTitleCardOfProps): RequestTitleCard => {
  const request = requestOf({ list, ask: title })
  return {
    key: `${place}:${requestKeyOf(title)}`,
    title,
    notes: upcomingNotesOf({ title, isKindShown }),
    standing: request === null ? null : statusStandingOf(shownStatusOf(request)),
    isRequested: request !== null || held.has(requestKeyOf(title)),
  }
}

// One of Discover's shelves: which it is, its heading and its cards.
export type UpcomingShelfRun = { shelf: UpcomingShelf; heading: string; cards: RequestTitleCard[] }

type RequestRunProps = { list: TitleRequests | undefined; held: HeldTitles }

type ShelfCardsOfProps = RequestRunProps & {
  shelf: UpcomingShelf
  titles: readonly UpcomingTitle[]
}

// A shelf's titles as its cards.
const shelfCardsOf = ({ shelf, titles, list, held }: ShelfCardsOfProps): RequestTitleCard[] =>
  titles.map((title) =>
    requestTitleCardOf({
      title,
      place: shelf,
      isKindShown: REQUESTS_SHELF_KINDS[shelf],
      list,
      held,
    }),
  )

type UpcomingShelvesOfProps = RequestRunProps & { upcoming: Upcoming }

// Discover: movies, TV shows, documentaries and anime, each a shelf, a shelf with nothing announced left out.
export const upcomingShelvesOf = ({
  upcoming,
  list,
  held,
}: UpcomingShelvesOfProps): UpcomingShelfRun[] =>
  REQUESTS_SHELF_ORDER.flatMap((shelf) => {
    const titles = shelfTitlesOf({ upcoming, shelf })
    return titles.length === 0
      ? []
      : [
          {
            shelf,
            heading: REQUESTS_COPY.shelves[shelf],
            cards: shelfCardsOf({ shelf, titles, list, held }),
          },
        ]
  })

type UpcomingShelfCardsOfProps = {
  shelf: UpcomingShelf
  // The shelf's pages read so far, in order.
  pages: readonly UpcomingPage[]
  list: TitleRequests | undefined
  // Whether the titles someone asked for, or a downloader holds, are left out.
  isHidingRequested: boolean
}

// What a shelf's own page shows of the pages read so far.
export type UpcomingShelfCards = {
  cards: RequestTitleCard[]
  // Whether every title read is left out as requested already.
  isAllRequested: boolean
}

/**
 * A shelf's own page: every title read so far, each once, since TMDB's order can shift between
 * pages and list one twice. A title only its downloader holds is checked by the app's own card,
 * which reads its holding as it is drawn.
 */
export const upcomingShelfCardsOf = ({
  shelf,
  pages,
  list,
  isHidingRequested,
}: UpcomingShelfCardsOfProps): UpcomingShelfCards => {
  const read = uniqueUpcomingTitles(pages.flatMap((page) => page.titles))
  const cards = shelfCardsOf({ shelf, titles: read, list, held: new Set() }).filter(
    ({ isRequested }) => !isHidingRequested || !isRequested,
  )
  return { cards, isAllRequested: read.length > 0 && cards.length === 0 }
}

// The search's place, which keeps its cards' keys apart from the shelves'.
export const REQUESTS_SEARCH_PLACE = 'search'

type SearchRunOfProps = RequestRunProps & { found: readonly FoundTitle[] }

// Where a title a library holds stands on its card.
const IN_LIBRARY = {
  label: REQUESTS_COPY.requests.inLibrary,
  tone: STANDING_TONES.good,
} as const satisfies CardStanding

// The titles of a search no library holds, which can be requested.
export const missingTitlesOf = (found: readonly FoundTitle[]): FoundTitle[] =>
  found.filter((title) => title.libraryItemId === null)

/**
 * What a search of every movie and show found, each naming its kind as the shelves' cards are. One
 * a library holds says so in place of its request, and wears no check, since nobody waits for it.
 */
export const searchRunOf = ({ found, list, held }: SearchRunOfProps): RequestTitleCard[] =>
  found.map((title) => ({
    ...requestTitleCardOf({
      title,
      place: REQUESTS_SEARCH_PLACE,
      isKindShown: true,
      list,
      held,
    }),
    ...(title.libraryItemId === null ? {} : { standing: IN_LIBRARY, isRequested: false }),
  }))
