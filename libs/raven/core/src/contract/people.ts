import { isCreditJob, isItemSummary, isMatchItemType } from '@/contract/items'
import {
  type Infer,
  defaulted,
  isBoolean,
  isNumber,
  isString,
  listOf,
  nullable,
  object,
  oneOf,
  union,
  literal,
} from '@/schema'

// What TMDB says of a person; every field is null when it has nothing.
export const isPersonProfile = object({
  imdbId: nullable(isString),
  // `YYYY-MM-DD`.
  birthday: nullable(isString),
  // `YYYY-MM-DD`.
  deathday: nullable(isString),
  placeOfBirth: nullable(isString),
  biography: nullable(isString),
  knownFor: nullable(isString),
})

export type PersonProfile = Infer<typeof isPersonProfile>

// The kind of work a credit is: TMDB's departments, folded to the ones a filmography tabs by, in its tabs' order.
export const FILMOGRAPHY_DEPARTMENTS = {
  acting: 'acting',
  directing: 'directing',
  writing: 'writing',
  producing: 'producing',
  crew: 'crew',
} as const

export const isFilmographyDepartment = oneOf(Object.values(FILMOGRAPHY_DEPARTMENTS))

export type FilmographyDepartment = Infer<typeof isFilmographyDepartment>

// One part a person played in a title; a title can hold several.
export const isFilmographyCredit = object({
  department: isFilmographyDepartment,
  role: nullable(isString),
  // How many episodes of a show the credit covers, when TMDB says.
  episodes: nullable(isNumber),
  // Whether they appear as themselves, as on a talk show.
  isSelf: isBoolean,
})

export type FilmographyCredit = Infer<typeof isFilmographyCredit>

// A movie or show a person is credited on in TMDB, and the item in raven when it holds one.
export const isFilmographyEntry = object({
  type: isMatchItemType,
  tmdbId: isString,
  title: isString,
  year: nullable(isNumber),
  // `YYYY-MM-DD`, or the part TMDB knows.
  released: nullable(isString),
  // TMDB's poster path, served through `/api/images/poster`.
  poster: nullable(isString),
  credits: listOf(isFilmographyCredit),
  item: nullable(isItemSummary),
})

export type FilmographyEntry = Infer<typeof isFilmographyEntry>

/**
 * A person's whole TMDB filmography: `ready` with its entries, `pending`
 * while the server fetches it, or `unavailable` when TMDB is not configured
 * or cannot be reached.
 */
export const FILMOGRAPHY_STATES = {
  ready: 'ready',
  pending: 'pending',
  unavailable: 'unavailable',
} as const

export const isPersonFilmography = union(
  object({
    state: literal(FILMOGRAPHY_STATES.ready),
    fetchedAt: isString,
    entries: listOf(isFilmographyEntry),
  }),
  object({ state: literal(FILMOGRAPHY_STATES.pending) }),
  object({ state: literal(FILMOGRAPHY_STATES.unavailable) }),
)

export type PersonFilmography = Infer<typeof isPersonFilmography>

// A person's page: who they are, and everything in raven they are credited on.
export const isPersonDetails = object({
  id: isNumber,
  tmdbId: isString,
  name: isString,
  photoVersion: nullable(isString),
  profile: nullable(isPersonProfile),
  filmography: isPersonFilmography,
  // Movies and shows on disk, newest first.
  credits: listOf(object({ item: isItemSummary, job: isCreditJob, role: nullable(isString) })),
})

export type PersonDetails = Infer<typeof isPersonDetails>

// The kinds of work a search by name finds titles by: who acts in them, who directs them and who produces them.
export const SEARCHED_DEPARTMENTS = [
  FILMOGRAPHY_DEPARTMENTS.acting,
  FILMOGRAPHY_DEPARTMENTS.directing,
  FILMOGRAPHY_DEPARTMENTS.producing,
] as const

export type SearchedDepartment = (typeof SEARCHED_DEPARTMENTS)[number]

// One kind of work a person does on the movies and shows in Raven the caller may see.
export const isPersonWork = object({
  department: oneOf(SEARCHED_DEPARTMENTS),
  // How many titles there are, of which `items` holds the newest.
  titles: isNumber,
  items: listOf(isItemSummary),
})

export type PersonWork = Infer<typeof isPersonWork>

/**
 * A person whose name a search matched, how many movies and shows in Raven the caller may see
 * they are credited on, and those they act in, direct or produce: the kind they do most first,
 * and none for someone credited only for other work, as a writer is.
 */
export const isPersonMatch = object({
  id: isNumber,
  name: isString,
  photoVersion: nullable(isString),
  titles: isNumber,
  // Left out by an older server, which finds people but names none of their titles.
  work: defaulted({ guard: listOf(isPersonWork), fallback: [] }),
})

export type PersonMatch = Infer<typeof isPersonMatch>

export const isPersonMatches = listOf(isPersonMatch)
