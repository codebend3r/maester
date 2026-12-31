import {
  type FilmographyDepartment,
  type FilmographyEntry,
  ITEM_IMAGE_KINDS,
  PERSON_COPY,
  type FilmTab,
  type TimelineDecade,
  type TimelineTitle,
  type TitleRequests,
  askOf,
  filmLineOf,
  filmTabsOf,
  filmsOpenOn,
  isFilmRequested,
  joinedOrNull,
  requestKeyOf,
  timelineDecadesOf,
  timelineLegendOf,
  timelineLineOf,
  timelineTitlesOf,
} from '@raven/core'

import {
  CARD_CHECKS,
  CARD_SHAPES,
  type Pictures,
  type ShelfCard,
  imageOf,
  pictureAt,
} from '@/queries/cards'
import { ROUTE_TARGETS, type RouteTarget, itemTarget } from '@/routes'

// A title on the timeline, with its card, said with its year and what they did on it.
export type CareerFilm = TimelineTitle & { card: ShelfCard }

// One kind of their work, with its films as posters.
export type CareerTab = { key: FilmographyDepartment; title: string; cards: ShelfCard[] }

// A person's filmography both ways their page shows it.
export type Career = {
  // Newest first, a decade at a time, for a list read down the page.
  decades: TimelineDecade<CareerFilm>[]
  // Oldest first, for a line across the screen.
  line: CareerFilm[]
  // Which side of the line is which; null where their work stands on one.
  legend: string | null
  tabs: CareerTab[]
  // The kind of work the films open on.
  opensOn: FilmographyDepartment
}

// A title they are credited on: its library item where Raven holds it, else its own Requests page.
export const filmographyTarget = (entry: FilmographyEntry): RouteTarget =>
  entry.item === null
    ? { kind: ROUTE_TARGETS.upcoming, title: askOf(entry) }
    : itemTarget(entry.item.id)

type EntryPictureProps = Pictures & { entry: FilmographyEntry }

// Raven's own poster where it holds the title, else TMDB's through the server's image cache.
const entryPictureOf = ({ entry, api, headersFor }: EntryPictureProps) => {
  const own = imageOf({ api, item: entry.item, kind: ITEM_IMAGE_KINDS.poster })
  const tmdb = entry.poster === null ? null : api.tmdbPosterSources(entry.poster).src
  return pictureAt({ uri: own ?? tmdb, headersFor })
}

type FilmCardProps = Pictures & {
  entry: FilmographyEntry
  // The view the card stands in, since one title has a card in each.
  place: string
  line: string | null
  list: TitleRequests | undefined
}

// A title as a poster card. One Raven does not hold opens its Requests page and wears the green check once it is requested.
const filmCard = ({ entry, place, line, list, ...pictures }: FilmCardProps): ShelfCard => ({
  key: `${place}:${requestKeyOf(entry)}`,
  title: entry.title,
  line,
  shape: CARD_SHAPES.poster,
  picture: entryPictureOf({ entry, ...pictures }),
  progress: 0,
  subject: null,
  check: isFilmRequested({ list, film: entry }) ? CARD_CHECKS.requested : null,
  target: filmographyTarget(entry),
})

type CareerTabsOfProps = Pictures & {
  tabs: readonly FilmTab[]
  list: TitleRequests | undefined
}

// Their films by kind of work, each kind's as poster cards.
export const careerTabsOf = ({ tabs, list, ...pictures }: CareerTabsOfProps): CareerTab[] =>
  tabs.map(({ department, name, films }) => ({
    key: department,
    title: name,
    cards: films.map((entry) =>
      filmCard({ entry, place: department, line: filmLineOf(entry), list, ...pictures }),
    ),
  }))

const TIMELINE_PLACE = 'timeline'

type CareerOfProps = Omit<CareerTabsOfProps, 'tabs'> & {
  entries: readonly FilmographyEntry[]
  // The work their name was pressed for; null where nothing says.
  asked: FilmographyDepartment | null
}

// A person's filmography as their page shows it; null for someone TMDB lists nothing for.
export const careerOf = ({ entries, list, asked, ...pictures }: CareerOfProps): Career | null => {
  const tabs = filmTabsOf(entries)
  const opensOn = filmsOpenOn({ tabs, asked })
  if (opensOn === null) return null
  const titles = timelineTitlesOf(entries).map((title) => ({
    ...title,
    card: filmCard({
      entry: title.entry,
      place: TIMELINE_PLACE,
      line: joinedOrNull({ parts: [title.when, title.words], separator: PERSON_COPY.separator }),
      list,
      ...pictures,
    }),
  }))
  return {
    decades: timelineDecadesOf(titles),
    line: timelineLineOf(titles),
    legend: timelineLegendOf(titles),
    tabs: careerTabsOf({ tabs, list, ...pictures }),
    opensOn,
  }
}
