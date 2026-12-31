import {
  ACTING_JOBS,
  type AccountNames,
  CREDIT_JOBS,
  type Credit,
  type MemberRequest,
  type HeldTitles,
  REQUESTS_COPY,
  REQUESTS_PAGES,
  REQUESTS_SEARCH_PLACE,
  type RequestTitleCard,
  type RequestsListPage,
  type TitleRequest,
  type TitleRequestAsk,
  type TitleRequests,
  type Upcoming,
  type UpcomingDetails,
  type UpcomingShelf,
  type UpcomingTitle,
  castMembers,
  everyoneLineOf,
  isLibraryRequest,
  requestCardStandingOf,
  requestKeyOf,
  requestNotesOf,
  requestsOn,
  searchRunOf,
  titleNotesOf,
  upcomingRatingsOf,
  upcomingShelvesOf,
  UPCOMING_SHELF_ROWS,
} from '@raven/core'

import { CARD_CHECKS, CARD_SHAPES, type Pictures, type ShelfCard, pictureAt } from '@/queries/cards'
import { BLANK_ITEM_PAGE, type ItemPage, personCardOf } from '@/queries/itemPage'
import type { GridSection } from '@/queries/libraryGrid'
import { type UpcomingFacts, releaseFactOf } from '@/queries/upcomingFacts'
import { ROUTE_TARGETS, type RouteTarget, itemTarget } from '@/routes'

type PosterOfProps = Pictures & { poster: string | null }

// A TMDB poster through the server's image cache, at the width a card needs.
const posterOf = ({ poster, api, headersFor }: PosterOfProps) =>
  pictureAt({ uri: poster === null ? null : api.tmdbPosterSources(poster).src, headersFor })

// A title's own Requests page.
const upcomingTarget = ({ type, tmdbId }: TitleRequestAsk): RouteTarget => ({
  kind: ROUTE_TARGETS.upcoming,
  title: { type, tmdbId },
})

type PosterCardProps = Pick<ShelfCard, 'key' | 'title' | 'picture' | 'target'> &
  Partial<Pick<ShelfCard, 'line' | 'check' | 'upcoming'>>

// A title on Requests as a poster card: nothing to resume or open a menu on, and no check unless it is requested.
const posterCard = ({ line = null, check = null, ...card }: PosterCardProps): ShelfCard => ({
  ...card,
  line,
  check,
  shape: CARD_SHAPES.poster,
  progress: 0,
  subject: null,
})

type OneRunProps = { key: string; cards: ShelfCard[] }

// A page that is one run of cards under no heading; no section with no card.
const oneRun = ({ key, cards }: OneRunProps): GridSection[] =>
  cards.length === 0 ? [] : [{ key, title: null, count: null, shape: CARD_SHAPES.poster, cards }]

// What Requests' posters are drawn from besides the titles: their pictures, and the viewer's own day as `YYYY-MM-DD`, which says whether a title is out.
export type PosterReads = Pictures & { today: string }

type UpcomingCardProps = PosterReads & { card: RequestTitleCard }

/**
 * A title out lately or still to come as the web's card has it: its poster and name over the day it
 * comes out, its scores, its kind on a shelf that holds both and where its request stands, with the
 * requested check where core gives it one. It opens the title's own page, where it can be
 * requested.
 */
const upcomingCard = ({
  card: { key, title, notes, standing, isRequested },
  today,
  api,
  headersFor,
}: UpcomingCardProps): ShelfCard =>
  posterCard({
    key: `upcoming:${key}`,
    title: title.title,
    upcoming: {
      released: releaseFactOf({ released: title.released, today }),
      ratings: upcomingRatingsOf(title),
      notes,
      standing,
    },
    picture: posterOf({ poster: title.poster, api, headersFor }),
    target: upcomingTarget(title),
    check: isRequested ? CARD_CHECKS.requested : null,
  })

type RequestRunProps = PosterReads & { list: TitleRequests | undefined; held: HeldTitles }

type UpcomingSectionsOfProps = RequestRunProps & { upcoming: Upcoming }

/**
 * The Discover page: the popular movies, TV shows, documentaries and anime out lately or on their
 * way, each its first rows of posters under its heading, which leads to the shelf's own page, the
 * most popular first; an empty shelf is left out.
 */
export const upcomingSectionsOf = ({
  today,
  api,
  headersFor,
  ...run
}: UpcomingSectionsOfProps): GridSection[] =>
  upcomingShelvesOf(run).map(({ shelf, heading, cards }) => ({
    key: shelf,
    title: heading,
    count: null,
    shape: CARD_SHAPES.poster,
    way: {
      target: { kind: ROUTE_TARGETS.upcomingShelf, shelf },
      label: REQUESTS_COPY.shelfPage.open(heading),
      rows: UPCOMING_SHELF_ROWS[shelf],
    },
    cards: cards.map((card) => upcomingCard({ card, today, api, headersFor })),
  }))

type UpcomingShelfSectionsOfProps = PosterReads & {
  shelf: UpcomingShelf
  cards: readonly RequestTitleCard[]
  // The titles a downloader holds, of those near the screen, which core's cards leave to each app to read.
  held: HeldTitles
}

// A shelf's own page: every title read so far as one run of posters; none with none.
export const upcomingShelfSectionsOf = ({
  shelf,
  cards,
  held,
  ...reads
}: UpcomingShelfSectionsOfProps): GridSection[] =>
  oneRun({
    key: shelf,
    cards: cards.map((card) =>
      upcomingCard({
        card: { ...card, isRequested: card.isRequested || held.has(requestKeyOf(card.title)) },
        ...reads,
      }),
    ),
  })

type SearchSectionsOfProps = RequestRunProps & { found: readonly UpcomingTitle[] }

/**
 * What a search of every movie and show finds: one run of posters, out already or still to come,
 * each naming its kind, as the shelves' cards are; none with none.
 */
export const searchSectionsOf = ({
  today,
  api,
  headersFor,
  ...run
}: SearchSectionsOfProps): GridSection[] =>
  oneRun({
    key: REQUESTS_SEARCH_PLACE,
    cards: searchRunOf(run).map((card) => upcomingCard({ card, today, api, headersFor })),
  })

// Each requested title's TMDB details, by its request's key, once read: its poster and the day it comes out.
export type RequestDetails = ReadonlyMap<string, UpcomingDetails>

// Where a request's card leads: the title in its library once a scan added it, else its own Requests page.
const requestTargetOf = (request: TitleRequest): RouteTarget =>
  isLibraryRequest(request) ? itemTarget(request.libraryItemId) : upcomingTarget(request)

type RequestFactsOfProps = {
  request: TitleRequest
  // The title's details; null while they are read.
  title: UpcomingDetails | null
  today: string
}

const requestFactsOf = ({ request, title, today }: RequestFactsOfProps): UpcomingFacts => ({
  released: releaseFactOf({ released: title === null ? undefined : title.released, today }),
  ratings: title === null ? [] : upcomingRatingsOf(title),
  notes: requestNotesOf(request),
  standing: requestCardStandingOf(request),
})

type RequestCardProps = PosterReads & { request: TitleRequest; details: RequestDetails }

// One request as a poster card: its day and its scores from the title's own details, its kind and the day it was asked for, and where it stands.
const requestCard = ({ request, details, today, api, headersFor }: RequestCardProps): ShelfCard => {
  const title = details.get(requestKeyOf(request)) ?? null
  return posterCard({
    key: `request:${requestKeyOf(request)}`,
    title: request.title,
    upcoming: requestFactsOf({ request, title, today }),
    picture: posterOf({ poster: title?.poster ?? null, api, headersFor }),
    target: requestTargetOf(request),
  })
}

type RequestSectionsOfProps = PosterReads & {
  page: RequestsListPage
  list: TitleRequests | undefined
  details: RequestDetails
}

// The Pending or Requests Added page: the caller's titles on their way as one run of posters; none with none.
export const requestSectionsOf = ({
  page,
  list,
  details,
  ...reads
}: RequestSectionsOfProps): GridSection[] =>
  oneRun({
    key: page,
    cards: requestsOn({ page, list }).map((request) => requestCard({ request, details, ...reads })),
  })

type EveryoneSectionsOfProps = { requests: readonly MemberRequest[]; names: AccountNames }

/**
 * The owner's All requests page: every request any account made and every held title, newest
 * first, a row each: its name over core's line for it. A row is words alone, so no poster is
 * read for it.
 */
export const everyoneSectionsOf = ({ requests, names }: EveryoneSectionsOfProps): GridSection[] =>
  oneRun({
    key: REQUESTS_PAGES.everyone,
    cards: requests.map((request) =>
      posterCard({
        key: `everyone:${requestKeyOf(request)}`,
        title: request.title,
        line: everyoneLineOf({ request, names }),
        picture: null,
        target: requestTargetOf(request),
      }),
    ),
  })

// How a run of names is joined, since Hermes has no `Intl.ListFormat`, which words the web's list.
const NAMES_LIST = { and: ' and ', separator: ', ', lastAnd: ', and ' } as const

// "A", "A and B" or "A, B, and C".
const namesListOf = (names: readonly string[]): string => {
  if (names.length <= 2) return names.join(NAMES_LIST.and)
  return `${names.slice(0, -1).join(NAMES_LIST.separator)}${NAMES_LIST.lastAnd}${names.at(-1) ?? ''}`
}

// The directors' names as one run of text, each once, or null when TMDB names none.
const directorsOf = (credits: readonly Credit[]): string | null => {
  const names = credits
    .filter((credit) => credit.job === CREDIT_JOBS.director)
    .map((credit) => credit.name)
    .filter((name, index, all) => all.indexOf(name) === index)
  return names.length === 0 ? null : namesListOf(names)
}

type UpcomingPageOfProps = PosterReads & {
  details: UpcomingDetails
  // What the page says under its request button: where the request stands, who asked, what is left today.
  notes: readonly string[]
}

/**
 * A Requests title's own page as an item's page draws it, the web's: its backdrop and poster, its
 * name and tagline, the day it comes out, its kind, length and genres, its scores as a library
 * title's are drawn, its directors, its summary and its cast. It has no file, version, episode or
 * shelf.
 */
export const upcomingPageOf = ({
  details,
  notes,
  today,
  api,
  headersFor,
}: UpcomingPageOfProps): ItemPage => {
  const credits = details.credits
  const directors = directorsOf(credits)
  return {
    ...BLANK_ITEM_PAGE,
    hero: {
      eyebrow: REQUESTS_COPY.title,
      logo: null,
      home: null,
      title: details.title,
      byline: directors === null ? null : REQUESTS_COPY.directedBy(directors),
      rating: null,
      ratings: upcomingRatingsOf(details),
      released: releaseFactOf({ released: details.released, today }),
      facts: titleNotesOf(details),
      progress: null,
      spot: null,
      check: null,
      poster: {
        shape: CARD_SHAPES.poster,
        picture: posterOf({ poster: details.poster, api, headersFor }),
      },
      backdrop: pictureAt({
        uri: details.backdrop === null ? null : api.tmdbBackdropSources(details.backdrop).src,
        headersFor,
      }),
      tagline: details.tagline,
      summary: details.summary,
      notes,
    },
    castTitle: REQUESTS_COPY.cast,
    // The directors are named in the byline instead.
    cast: castMembers(credits.filter((credit) => ACTING_JOBS.has(credit.job))).map((member) =>
      personCardOf({ member, api, headersFor }),
    ),
  }
}
