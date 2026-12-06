import {
  ACTING_JOBS,
  type AccountNames,
  CREDIT_JOBS,
  type Credit,
  type MemberRequest,
  REQUESTS_COPY,
  REQUESTS_PAGES,
  REQUESTS_SHELF_KINDS,
  REQUESTS_SHELF_ORDER,
  type RequestsListPage,
  type TitleRequest,
  type TitleRequestAsk,
  type TitleRequests,
  type Upcoming,
  type UpcomingDetails,
  type UpcomingTitle,
  castMembers,
  everyoneLineOf,
  formatAirDate,
  isLibraryRequest,
  kindOf,
  requestCardLineOf,
  requestKeyOf,
  requestOf,
  requestsOn,
  shelfTitlesOf,
  upcomingCardLineOf,
} from '@raven/core'

import { CARD_CHECKS, CARD_SHAPES, type Pictures, type ShelfCard, pictureAt } from '@/queries/cards'
import { BLANK_ITEM_PAGE, type ItemPage, personCardOf } from '@/queries/itemPage'
import type { GridSection } from '@/queries/libraryGrid'
import { present } from '@/queries/lines'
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

type PosterCardProps = Pick<ShelfCard, 'key' | 'title' | 'line' | 'picture' | 'target'> &
  Partial<Pick<ShelfCard, 'check'>>

// A title on Requests as a poster card: nothing to resume or open a menu on, and no check unless it is requested.
const posterCard = ({ check = null, ...card }: PosterCardProps): ShelfCard => ({
  ...card,
  check,
  shape: CARD_SHAPES.poster,
  progress: 0,
  subject: null,
})

type OneRunProps = { key: string; cards: ShelfCard[] }

// A page that is one run of cards under no heading; no section with no card.
const oneRun = ({ key, cards }: OneRunProps): GridSection[] =>
  cards.length === 0 ? [] : [{ key, title: null, count: null, shape: CARD_SHAPES.poster, cards }]

// The keys of the titles a downloader holds already, though nobody asked through raven.
export type HeldTitles = ReadonlySet<string>

type UpcomingCardProps = Pictures & {
  title: UpcomingTitle
  // Where the card sits, which keeps its key apart from the same title's elsewhere: a shelf, or the search.
  place: string
  // Whether the card names its kind: only where movies and shows sit together.
  isKindShown: boolean
  list: TitleRequests | undefined
  held: HeldTitles
}

/**
 * A title out lately or still to come as a library's poster card, the web's: its poster and name
 * over core's line for it. A title requested through raven, or that its Sonarr or Radarr holds
 * already, wears the requested check. It opens the title's own page, where it can be requested.
 */
const upcomingCard = ({
  title,
  place,
  isKindShown,
  list,
  held,
  api,
  headersFor,
}: UpcomingCardProps): ShelfCard => {
  const request = requestOf({ list, ask: title })
  const isRequested = request !== null || held.has(requestKeyOf(title))
  return posterCard({
    key: `upcoming:${place}:${requestKeyOf(title)}`,
    title: title.title,
    line: upcomingCardLineOf({ title, isKindShown, request }),
    picture: posterOf({ poster: title.poster, api, headersFor }),
    target: upcomingTarget(title),
    check: isRequested ? CARD_CHECKS.requested : null,
  })
}

type UpcomingSectionsOfProps = Pictures & {
  upcoming: Upcoming
  list: TitleRequests | undefined
  held: HeldTitles
}

/**
 * The Discover page: the popular movies, TV shows, documentaries and anime out lately or on their
 * way, each a run of posters under its heading, the most popular first; an empty shelf is left
 * out.
 */
export const upcomingSectionsOf = ({
  upcoming,
  list,
  held,
  api,
  headersFor,
}: UpcomingSectionsOfProps): GridSection[] =>
  REQUESTS_SHELF_ORDER.flatMap((shelf) => {
    const titles = shelfTitlesOf({ upcoming, shelf })
    return titles.length === 0
      ? []
      : [
          {
            key: shelf,
            title: REQUESTS_COPY.shelves[shelf],
            count: null,
            shape: CARD_SHAPES.poster,
            isOpenFirst: true,
            cards: titles.map((title) =>
              upcomingCard({
                title,
                place: shelf,
                isKindShown: REQUESTS_SHELF_KINDS[shelf],
                list,
                held,
                api,
                headersFor,
              }),
            ),
          },
        ]
  })

// The search's place, which keeps its cards' keys apart from the shelves'.
const SEARCH_PLACE = 'search'

type SearchSectionsOfProps = Pictures & {
  found: readonly UpcomingTitle[]
  list: TitleRequests | undefined
  held: HeldTitles
}

/**
 * What a search of every movie and show finds: one run of posters, out already or still to come,
 * each naming its kind, as the shelves' cards are; none with none.
 */
export const searchSectionsOf = ({
  found,
  list,
  held,
  api,
  headersFor,
}: SearchSectionsOfProps): GridSection[] =>
  oneRun({
    key: SEARCH_PLACE,
    cards: found.map((title) =>
      upcomingCard({
        title,
        place: SEARCH_PLACE,
        isKindShown: true,
        list,
        held,
        api,
        headersFor,
      }),
    ),
  })

// Each requested title's TMDB details, by its request's key, once read: its poster and the day it comes out.
export type RequestDetails = ReadonlyMap<string, UpcomingDetails>

// Where a request's card leads: the title in its library once a scan added it, else its own Requests page.
const requestTargetOf = (request: TitleRequest): RouteTarget =>
  isLibraryRequest(request) ? itemTarget(request.libraryItemId) : upcomingTarget(request)

type RequestCardProps = Pictures & { request: TitleRequest; details: RequestDetails }

// One request as a poster card, over core's line for it.
const requestCard = ({ request, details, api, headersFor }: RequestCardProps): ShelfCard => {
  const title = details.get(requestKeyOf(request)) ?? null
  return posterCard({
    key: `request:${requestKeyOf(request)}`,
    title: request.title,
    line: requestCardLineOf({ request, released: title?.released ?? null }),
    picture: posterOf({ poster: title?.poster ?? null, api, headersFor }),
    target: requestTargetOf(request),
  })
}

type RequestSectionsOfProps = Pictures & {
  page: RequestsListPage
  list: TitleRequests | undefined
  details: RequestDetails
}

// The Pending or Requests Added page: the caller's titles on their way as one run of posters; none with none.
export const requestSectionsOf = ({
  page,
  list,
  details,
  api,
  headersFor,
}: RequestSectionsOfProps): GridSection[] =>
  oneRun({
    key: page,
    cards: requestsOn({ page, list }).map((request) =>
      requestCard({ request, details, api, headersFor }),
    ),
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

type UpcomingPageOfProps = Pictures & {
  details: UpcomingDetails
  // What the page says under its request button: where the request stands, who asked, what is left today.
  notes: readonly string[]
}

/**
 * A Requests title's own page as an item's page draws it, the web's: its backdrop and poster,
 * its name and tagline, the day it comes out with its Metascore once it has one, its kind, length
 * and genres, its directors,
 * its summary and its cast. It has no file, version, episode or shelf.
 */
export const upcomingPageOf = ({
  details,
  notes,
  api,
  headersFor,
}: UpcomingPageOfProps): ItemPage => {
  const credits = details.credits ?? []
  const directors = directorsOf(credits)
  const score = details.metacritic ?? null
  return {
    ...BLANK_ITEM_PAGE,
    hero: {
      eyebrow: REQUESTS_COPY.title,
      logo: null,
      home: null,
      title: details.title,
      byline: directors === null ? null : REQUESTS_COPY.directedBy(directors),
      rating: null,
      ratings: [],
      facts: present([
        formatAirDate(details.released),
        score === null ? null : REQUESTS_COPY.metacritic(score),
        kindOf(details),
        details.runtime === null ? null : REQUESTS_COPY.minutes(details.runtime),
        ...details.genres,
      ]),
      progress: null,
      poster: {
        shape: CARD_SHAPES.poster,
        picture: posterOf({ poster: details.poster, api, headersFor }),
      },
      backdrop: pictureAt({
        uri: details.backdrop === null ? null : api.tmdbBackdropUrl(details.backdrop),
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
