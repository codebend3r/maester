import {
  type FilmTab,
  type FilmographyDepartment,
  type FilmographyEntry,
  PERSON_VIEWS,
  type PersonView,
  TIMELINE_LANES,
  type TimelineTitle,
  type TitleRequests,
  askOf,
  filmLineOf,
  filmRowsOf,
  isFilmRequested,
  requestKeyOf,
  timelineLineOf,
} from '@raven/core'

import { type Screen, SCREEN_KINDS } from '@/navigation/screens'
import { posterOf } from '@/screens/cards'
import { api } from '@/server/server'
import { CAREER_LINE, POSTER_GRID } from '@/theme/tokens'

// A title they worked on, as a poster the remote lands on, and the screen it opens.
export type CareerCard = {
  // Unique on the page, since one title stands under each kind of work they did on it.
  key: string
  title: string
  poster: string | null
  isRequested: boolean
  // Its year and what they did on it.
  line: string
  opens: Screen
}

// A title at its place on the timeline.
export type LineCard = CareerCard & {
  when: string
  // Whether it stands under the line, as one they only acted in does.
  isBelow: boolean
} & Pick<TimelineTitle, 'fact' | 'plate'>

type CareerRows = {
  // A run of the line, and whether anything on it stands over the line.
  [PERSON_VIEWS.timeline]: { cards: LineCard[]; hasAbove: boolean }
  [PERSON_VIEWS.films]: { cards: CareerCard[] }
}

export type CareerRow<View extends PersonView = PersonView> = {
  [V in View]: { view: V; key: string } & CareerRows[V]
}[View]

type CardOfProps = {
  entry: FilmographyEntry
  place: string
  line: string
  list: TitleRequests | undefined
}

// Raven's own poster and page for a title it holds, else TMDB's poster and its page on Requests, checked once it is requested.
const cardOf = ({ entry, place, line, list }: CardOfProps): CareerCard => {
  const { item, poster, title } = entry
  return {
    key: `${place}:${requestKeyOf(entry)}`,
    title,
    poster: posterOf(item) ?? (poster === null ? null : api.tmdbPosterSources(poster).src),
    isRequested: isFilmRequested({ list, film: entry }),
    line,
    opens:
      item === null
        ? { kind: SCREEN_KINDS.requestTitle, ask: askOf(entry) }
        : { kind: SCREEN_KINDS.item, itemId: item.id },
  }
}

type LineRowsOfProps = { titles: readonly TimelineTitle[]; list: TitleRequests | undefined }

// A career along a line, the oldest first, in runs as long as the screen is wide.
export const lineRowsOf = ({
  titles,
  list,
}: LineRowsOfProps): CareerRow<typeof PERSON_VIEWS.timeline>[] => {
  const cards = timelineLineOf(titles).map(
    ({ entry, lane, when, words, fact, plate }): LineCard => ({
      ...cardOf({ entry, place: PERSON_VIEWS.timeline, line: `${when}, ${words}`, list }),
      when,
      isBelow: lane === TIMELINE_LANES.screen,
      fact,
      plate,
    }),
  )
  return filmRowsOf({ films: cards, columns: CAREER_LINE.columns }).map((run) => ({
    view: PERSON_VIEWS.timeline,
    key: run.map(({ key }) => key).join(),
    cards: run,
    hasAbove: run.some(({ isBelow }) => !isBelow),
  }))
}

type PosterRowsOfProps = {
  tabs: readonly FilmTab[]
  department: FilmographyDepartment
  list: TitleRequests | undefined
}

// One kind of their work as posters, the newest first, seven to a row.
export const posterRowsOf = ({
  tabs,
  department,
  list,
}: PosterRowsOfProps): CareerRow<typeof PERSON_VIEWS.films>[] => {
  const films = tabs.find((tab) => tab.department === department)?.films ?? []
  const cards = films.map((entry) =>
    cardOf({ entry, place: department, line: filmLineOf(entry), list }),
  )
  return filmRowsOf({ films: cards, columns: POSTER_GRID.columns }).map((row) => ({
    view: PERSON_VIEWS.films,
    key: row.map(({ key }) => key).join(),
    cards: row,
  }))
}

type RowsOfProps = LineRowsOfProps & PosterRowsOfProps

const ROWS_OF = {
  [PERSON_VIEWS.timeline]: lineRowsOf,
  [PERSON_VIEWS.films]: posterRowsOf,
} as const satisfies Record<PersonView, (props: RowsOfProps) => CareerRow[]>

type CareerRowsOfProps = RowsOfProps & { view: PersonView }

// Someone's career in rows, as the view shown lays it out.
export const careerRowsOf = ({ view, ...props }: CareerRowsOfProps): CareerRow[] =>
  ROWS_OF[view](props)

type RowAtProps = { rows: readonly CareerRow[]; leftFrom: string | null }

// Which row holds the card the page was left from; -1 where none does.
export const rowLeftFrom = ({ rows, leftFrom }: RowAtProps): number =>
  rows.findIndex(({ cards }) => cards.some(({ key }) => key === leftFrom))
