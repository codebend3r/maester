import {
  type FoundTitle,
  HOME_SHELF_TYPES,
  type HomeShelf,
  type Library,
  PEOPLE_SEARCH_COPY,
  type PersonMatch,
  REQUESTS_COPY,
  type MediaItem,
  type Rating,
  type RatingSource,
  type ShowEntry,
  cardLink,
  cardTitle,
  formatAirDate,
  inSourceOrder,
  jobLineOf,
  missingTitlesOf,
  personWorkPath,
  pickScore,
  requestKeyOf,
  searchedMemberOf,
  searchedPeopleOf,
  showEntryPath,
  withLibraries,
} from '@raven/core'
import { Icon, PictureChips } from '@raven/ui'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { matchPath } from 'react-router-dom'
import { PersonPhoto } from '@/components/PeopleRow/PersonPhoto'
import { ItemPoster, PosterImage, TmdbPoster } from '@/components/PosterImage/PosterImage'
import { RatingBadge } from '@/components/RatingPanel/RatingPanel'
import { SITE_SEARCH_COPY } from '@/components/SiteSearch/copy'
import styles from '@/components/SiteSearch/SiteSearch.module.scss'
import { APP_PATHS, comingSoonTitlePath } from '@/lib/appPaths'
import { POSTER_SIZES } from '@/lib/posters'
import {
  homeSearchQuery,
  librariesQuery,
  peopleSearchQuery,
  upcomingSearchQuery,
} from '@/lib/queries'

// How many titles a list of one section offers.
const MAX_SUGGESTIONS = 8

/**
 * How many rows each of home's sections offers: what the libraries hold gets
 * the most room, and the people and what no library holds stay short under it.
 */
const MAX_AVAILABLE = 5
const MAX_PEOPLE = 3
const MAX_UNAVAILABLE = 4

// How a row's picture is framed: a title's poster upright, a person's photo round.
export const PICTURE_FRAMES = { poster: 'poster', photo: 'photo' } as const

export type PictureFrame = (typeof PICTURE_FRAMES)[keyof typeof PICTURE_FRAMES]

// One title or person the list offers: where it opens, its name, its line of facts, its picture and what its row ends with.
export type Suggestion = {
  key: string
  to: string
  state?: unknown
  title: string
  facts: ReactNode[]
  frame: PictureFrame
  picture: ReactNode
  aside: ReactNode
}

// How many scores a row ends with.
const SHOWN_SCORES = 2

type LeadScoresProps = { ratings: readonly Rating[]; source: RatingSource }

// A title's first scores: its library's chosen source's, else TMDB's, then the rest in a ratings panel's order.
const leadScores = ({ ratings, source }: LeadScoresProps): Rating[] => {
  const lead = pickScore({ ratings, source })
  return [lead, ...inSourceOrder(ratings).filter((rating) => rating !== lead)]
    .filter((rating): rating is Rating => rating != null)
    .slice(0, SHOWN_SCORES)
}

type SuggestionAsideProps = LeadScoresProps & { media: MediaItem | null }

// The end of a library title's row: its file's resolution, range and codec chips, then two of its scores.
const SuggestionAside = ({ media, ratings, source }: SuggestionAsideProps) => (
  <span className={styles.aside}>
    {media && <PictureChips media={media} />}
    {leadScores({ ratings, source }).map((rating) => (
      <RatingBadge key={rating.source} rating={rating} />
    ))}
  </span>
)

type MediaSuggestionProps = { media: MediaItem; library: Library }

const mediaSuggestion = ({ media, library }: MediaSuggestionProps): Suggestion => {
  const { title, date } = cardTitle(media)
  const link = cardLink({ media, hasPages: true })
  return {
    key: `media:${media.id}`,
    to: link.to,
    state: link.state,
    title,
    facts: [date, library.name],
    frame: PICTURE_FRAMES.poster,
    picture: <PosterImage media={media} sizes={POSTER_SIZES.list} />,
    aside: (
      <SuggestionAside
        media={media}
        ratings={media.item?.ratings ?? []}
        source={library.settings.ratingsSource}
      />
    ),
  }
}

type ShowSuggestionProps = { entry: ShowEntry; library: Library }

const showSuggestion = ({ entry, library }: ShowSuggestionProps): Suggestion => ({
  key: `show:${entry.show.id}`,
  to: showEntryPath(entry),
  title: entry.show.title,
  facts: [entry.show.year == null ? null : String(entry.show.year), library.name],
  frame: PICTURE_FRAMES.poster,
  picture: <ItemPoster item={entry.show} sizes={POSTER_SIZES.list} />,
  aside: (
    <SuggestionAside
      media={null}
      ratings={entry.show.ratings}
      source={library.settings.ratingsSource}
    />
  ),
})

type ShelfSuggestionsProps = { shelf: HomeShelf; library: Library }

// A library's matches as suggestions: its shows, or its videos.
const shelfSuggestions = ({ shelf, library }: ShelfSuggestionsProps): Suggestion[] => {
  switch (shelf.type) {
    case HOME_SHELF_TYPES.media:
      return shelf.media.map((media) => mediaSuggestion({ media, library }))
    case HOME_SHELF_TYPES.shows:
      return shelf.shows.map((entry) => showSuggestion({ entry, library }))
    default: {
      const unknown: never = shelf
      return unknown
    }
  }
}

type SuggestionsOfProps = { shelves: readonly HomeShelf[]; libraries: readonly Library[] }

// The first titles the search found, in the side menu's library order.
const suggestionsOf = ({ shelves, libraries }: SuggestionsOfProps): Suggestion[] =>
  withLibraries({ shelves, libraries })
    .flatMap((found) => shelfSuggestions(found))
    .slice(0, MAX_AVAILABLE)

// A person as a suggestion: what they do, how many of the libraries' titles they are on, and their page.
const personSuggestion = (person: PersonMatch): Suggestion => ({
  key: `person:${person.id}`,
  to: personWorkPath(searchedMemberOf(person)),
  title: person.name,
  facts: [jobLineOf(person)],
  frame: PICTURE_FRAMES.photo,
  picture: <PersonPhoto person={searchedMemberOf(person)} />,
  aside: <span className={styles.count}>{PEOPLE_SEARCH_COPY.titles(person.titles)}</span>,
})

// What ends the row of a title no library holds: where it opens, it can be requested.
const RequestAside = () => (
  <span className={styles.request}>
    <Icon name="download" size={14} />
    {SITE_SEARCH_COPY.request}
  </span>
)

// What ends the row of a title a library holds, on Requests' pages: where it opens, the way to it there.
const InLibraryAside = () => (
  <span className={styles.request}>
    <Icon name="check" size={14} />
    {REQUESTS_COPY.requests.inLibrary}
  </span>
)

type UpcomingSuggestionProps = {
  title: FoundTitle
  // What ends its row while no library holds it.
  missingAside: ReactNode
}

// An upcoming title as a suggestion: it opens the title's Coming soon page, where it is requested or opened in its library.
const upcomingSuggestion = ({ title, missingAside }: UpcomingSuggestionProps): Suggestion => ({
  key: `upcoming:${requestKeyOf(title)}`,
  to: comingSoonTitlePath(title),
  title: title.title,
  facts: [formatAirDate(title.released), REQUESTS_COPY.kinds[title.type]],
  frame: PICTURE_FRAMES.poster,
  picture: (
    <TmdbPoster poster={title.poster} sizes={POSTER_SIZES.list} className={styles.upcomingPoster} />
  ),
  aside: title.libraryItemId === null ? missingAside : <InLibraryAside />,
})

type UpcomingSuggestionsOfProps = {
  titles: readonly FoundTitle[]
  most: number
  missingAside: ReactNode
}

const upcomingSuggestionsOf = ({
  titles,
  most,
  missingAside,
}: UpcomingSuggestionsOfProps): Suggestion[] =>
  titles.slice(0, most).map((title) => upcomingSuggestion({ title, missingAside }))

/**
 * What the box searches: every library, or, on Coming soon's pages, every
 * movie and show on TMDB, those a library holds among them.
 */
const SEARCH_SCOPES = { libraries: 'libraries', upcoming: 'upcoming' } as const

type SearchScope = (typeof SEARCH_SCOPES)[keyof typeof SEARCH_SCOPES]

// The list's sections: what a library holds, who acts in, directs or produces it, and what no library holds.
const SECTION_KEYS = {
  available: 'available',
  people: 'people',
  unavailable: 'unavailable',
} as const

type ScopePlan = {
  placeholder: string
  /**
   * Whether home shows every result: then the list ends with the row that
   * opens it and Enter with no pick does too. An upcoming search has no such
   * page, so Enter opens the pick, else the first title.
   */
  hasResultsPage: boolean
}

export const SCOPE_PLANS = {
  [SEARCH_SCOPES.libraries]: {
    placeholder: SITE_SEARCH_COPY.searchEveryLibrary,
    hasResultsPage: true,
  },
  [SEARCH_SCOPES.upcoming]: {
    placeholder: SITE_SEARCH_COPY.searchUpcoming,
    hasResultsPage: false,
  },
} as const satisfies Record<SearchScope, ScopePlan>

// A row of the list: a title or person it found, or the row that opens every result.
export const ROW_KINDS = { title: 'title', all: 'all' } as const

export type Row =
  | { kind: typeof ROW_KINDS.title; key: string; suggestion: Suggestion }
  | { kind: typeof ROW_KINDS.all; key: string }

const ALL_ROW: Row = { kind: ROW_KINDS.all, key: ROW_KINDS.all }

const titleRow = (suggestion: Suggestion): Row => ({
  kind: ROW_KINDS.title,
  key: suggestion.key,
  suggestion,
})

/**
 * One section of the list, answered by a search of its own: its heading,
 * none where the list has one section, its rows, and what it says while it
 * has no title to offer.
 */
type Section = {
  key: string
  heading: string | null
  rows: Row[]
  note: string | null
  // Whether its search is still on its way, the last answer standing in meanwhile.
  isBusy: boolean
}

// What a section's search has to say for itself, as TanStack Query reads it.
type SearchRead = { isPending: boolean; isFetching: boolean }

type SectionOfProps = {
  key: string
  heading: string | null
  read: SearchRead
  found: Suggestion[]
  // The rows after its titles, which stand whatever it found.
  ending?: Row[]
  searching: string
  nothing: string
}

const sectionOf = ({
  key,
  heading,
  read,
  found,
  ending = [],
  searching,
  nothing,
}: SectionOfProps): Section => {
  const unanswered = read.isPending ? searching : nothing
  return {
    key,
    heading,
    rows: [...found.map(titleRow), ...ending],
    note: found.length > 0 ? null : unanswered,
    isBusy: read.isFetching,
  }
}

type PeopleSectionsOfProps = { found: PersonMatch[] | undefined; isBusy: boolean }

// The people's section, there only once someone is found, since most searches name a title.
const peopleSectionsOf = ({ found, isBusy }: PeopleSectionsOfProps): Section[] => {
  const people = searchedPeopleOf(found).slice(0, MAX_PEOPLE)
  if (people.length === 0) return []
  const rows = people.map((person) => titleRow(personSuggestion(person)))
  return [{ key: SECTION_KEYS.people, heading: PEOPLE_SEARCH_COPY.title, rows, note: null, isBusy }]
}

type UseScopeSectionsProps = { scope: SearchScope; asked: string }

/**
 * The list's sections for `asked`. Home's scope asks three searches at once,
 * what the libraries hold, whose names match and what no library holds, and
 * each fills its own section as it answers, so a slow one never holds the
 * others up. What no library holds goes unshown if its search fails: with
 * no TMDB to ask there is nothing to request.
 * Coming soon's scope asks the one search. Every query runs on every page,
 * the others asked for nothing, so the hooks keep their order as the scope
 * changes.
 */
export const useScopeSections = ({ scope, asked }: UseScopeSectionsProps): Section[] => {
  const askedOfLibraries = scope === SEARCH_SCOPES.libraries ? asked : ''
  const results = useQuery(homeSearchQuery(askedOfLibraries))
  const libraries = useQuery({ ...librariesQuery, enabled: askedOfLibraries !== '' }).data ?? []
  const people = useQuery(peopleSearchQuery(askedOfLibraries))
  const upcoming = useQuery(upcomingSearchQuery(asked))
  const everyTitle = upcoming.data?.titles ?? []
  const byScope = {
    [SEARCH_SCOPES.libraries]: [
      sectionOf({
        key: SECTION_KEYS.available,
        heading: SITE_SEARCH_COPY.available,
        read: results,
        found: suggestionsOf({ shelves: results.data ?? [], libraries }),
        ending: SCOPE_PLANS[SEARCH_SCOPES.libraries].hasResultsPage ? [ALL_ROW] : [],
        searching: SITE_SEARCH_COPY.searching,
        nothing: SITE_SEARCH_COPY.nothingAvailable,
      }),
      ...peopleSectionsOf({ found: people.data, isBusy: people.isFetching }),
      ...(upcoming.isError
        ? []
        : [
            sectionOf({
              key: SECTION_KEYS.unavailable,
              heading: SITE_SEARCH_COPY.notAvailable,
              read: upcoming,
              found: upcomingSuggestionsOf({
                titles: missingTitlesOf(everyTitle),
                most: MAX_UNAVAILABLE,
                missingAside: <RequestAside />,
              }),
              searching: SITE_SEARCH_COPY.searchingUpcoming,
              nothing: SITE_SEARCH_COPY.nothingToRequest,
            }),
          ]),
    ],
    [SEARCH_SCOPES.upcoming]: [
      sectionOf({
        key: SECTION_KEYS.unavailable,
        heading: null,
        read: upcoming,
        found: upcomingSuggestionsOf({
          titles: everyTitle,
          most: MAX_SUGGESTIONS,
          missingAside: null,
        }),
        searching: SITE_SEARCH_COPY.searchingUpcoming,
        nothing: SITE_SEARCH_COPY.nothingYet,
      }),
    ],
  } as const satisfies Record<SearchScope, Section[]>
  return byScope[scope]
}

export const scopeOf = (pathname: string): SearchScope =>
  matchPath({ path: APP_PATHS.comingSoon, end: false }, pathname) === null
    ? SEARCH_SCOPES.libraries
    : SEARCH_SCOPES.upcoming
