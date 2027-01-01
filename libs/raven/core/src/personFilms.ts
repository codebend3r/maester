import {
  type FilmographyDepartment,
  type FilmographyEntry,
  isFilmographyDepartment,
} from '@/contract/people'
import { PERSON_COPY, openingFilmography } from '@/people'
import { unique } from '@/unique'

type RolesOfProps = Pick<FilmographyEntry, 'credits'>

// Their parts in a title, each once.
export const rolesOf = ({ credits }: RolesOfProps): string[] =>
  unique(credits.flatMap(({ role }) => (role ? [role] : [])))

// A film's year and every part they had in it, for a card under one kind of their work: "2026 · Rudy".
export const filmLineOf = ({ year, credits }: FilmographyEntry): string =>
  [year === null ? PERSON_COPY.undated : String(year), ...rolesOf({ credits })].join(
    PERSON_COPY.separator,
  )

type FilmRowsOfProps<Film> = { films: readonly Film[]; columns: number }

/**
 * Films as rows of `columns`, the last as long as what is left: the line where it carries on
 * under itself, or a grid of posters, for a client that lays its own rows out.
 */
export const filmRowsOf = <Film>({ films, columns }: FilmRowsOfProps<Film>): Film[][] =>
  Array.from({ length: Math.ceil(films.length / columns) }, (_, row) =>
    films.slice(row * columns, (row + 1) * columns),
  )

export type FilmTab = {
  department: FilmographyDepartment
  name: string
  // Newest first, as the server lists them, each with only its credits in this kind of work.
  films: FilmographyEntry[]
}

/**
 * The kinds of work they have films in, each with its films, always in the one order. A title
 * they both act in and produce sits in both.
 */
export const filmTabsOf = (entries: readonly FilmographyEntry[]): FilmTab[] =>
  isFilmographyDepartment.values.flatMap((department) => {
    const films = openingFilmography({ entries, department })
    return films.length === 0
      ? []
      : [{ department, name: PERSON_COPY.departments[department], films }]
  })

type FilmsOpenOnProps = {
  tabs: readonly FilmTab[]
  // The work their name was pressed for, where that is known.
  asked: FilmographyDepartment | null
}

/**
 * The kind of work the films open on where each kind has a tab: the one their name was pressed
 * for, else the one they have the most of; null with no films.
 */
export const filmsOpenOn = ({ tabs, asked }: FilmsOpenOnProps): FilmographyDepartment | null => {
  if (tabs.some(({ department }) => department === asked)) return asked
  return tabs.toSorted((one, other) => other.films.length - one.films.length)[0]?.department ?? null
}
