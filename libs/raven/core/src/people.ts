import { type CastMember, JOB_NAMES } from '@/cast'
import { ACTING_JOBS, CREDIT_JOBS, type CreditJob } from '@/contract/items'
import {
  FILMOGRAPHY_DEPARTMENTS,
  FILMOGRAPHY_STATES,
  type FilmographyDepartment,
  type FilmographyEntry,
  type PersonDetails,
  type PersonMatch,
  type PersonProfile,
  type PersonWork,
  type SearchedDepartment,
} from '@/contract/people'
import { plural } from '@/plural'

type DiedAgedProps = { day: string; age: number }

const SEPARATOR = ' · '

// A person's page's words every client says alike.
export const PERSON_COPY = {
  separator: SEPARATOR,
  // The groups raven's own titles credit them in, when TMDB has no filmography to give.
  groups: {
    acting: 'Acting',
    directing: 'Directing',
    writing: 'Writing',
    producing: 'Producing',
  },
  departments: {
    [FILMOGRAPHY_DEPARTMENTS.acting]: 'Acting',
    [FILMOGRAPHY_DEPARTMENTS.directing]: 'Directing',
    [FILMOGRAPHY_DEPARTMENTS.writing]: 'Writing',
    [FILMOGRAPHY_DEPARTMENTS.producing]: 'Producing',
    [FILMOGRAPHY_DEPARTMENTS.crew]: 'Crew',
  } as const satisfies Record<FilmographyDepartment, string>,
  titlesOnRaven: (count: number) =>
    `${plural({ n: count, one: 'title', many: 'titles' })} on Raven`,
  inYourLibraries: (count: number) =>
    `In your libraries${SEPARATOR}${plural({ n: count, one: 'credit', many: 'credits' })}`,
  filmography: 'Filmography',
  tmdbUnreachable: 'TMDB could not be reached, so this lists only what raven holds.',
  nothingCredits: (name: string) => `Nothing in raven credits ${name} yet.`,
  fetchingFilmography: (name: string) => `Fetching ${name}'s filmography`,
  noTitles: (name: string) => `TMDB lists no titles for ${name}.`,
  born: (day: string) => `Born ${day}`,
  bornIn: (place: string) => ` in ${place}`,
  yearsOld: (age: number) => plural({ n: age, one: 'year old', many: 'years old' }),
  died: (day: string) => `Died ${day}`,
  diedAged: ({ day, age }: DiedAgedProps) => `Died ${day}, aged ${age}`,
  // A title with no date yet.
  undated: 'TBA',
} as const

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/u

type DayParts = { year: number; month: number; day: number }

// A `YYYY-MM-DD` day's parts; null for anything else.
const partsOf = (day: string | null): DayParts | null => {
  const match = day === null ? null : DAY.exec(day)
  if (match === null) return null
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
}

// Named parts rather than `dateStyle`, which a TV's Hermes does not read; both say "November 21, 2000".
const longDate = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
})

// A `YYYY-MM-DD` day as the reader writes it, "November 21, 2000"; null for anything else.
export const dayWordsOf = (day: string): string | null => {
  const parts = partsOf(day)
  // Built and read in UTC, so no time zone moves it to the day before.
  return parts === null ? null : longDate.format(Date.UTC(parts.year, parts.month - 1, parts.day))
}

type AgeOnProps = { birthday: string | null; on: string | null }

/**
 * Whole years from `birthday` to `on`, both `YYYY-MM-DD`; null when either is missing or
 * malformed, or `on` comes before `birthday`. Read from the strings, not a `Date`, so no time
 * zone can move the day; a Feb 29 birthday comes on Mar 1 in a year without one.
 */
export const ageOn = ({ birthday, on }: AgeOnProps): number | null => {
  const born = partsOf(birthday)
  const now = partsOf(on)
  if (born === null || now === null) return null
  const hasHadBirthday = now.month > born.month || (now.month === born.month && now.day >= born.day)
  const age = now.year - born.year - (hasHadBirthday ? 0 : 1)
  return age < 0 ? null : age
}

const twoDigits = (n: number): string => String(n).padStart(2, '0')

// The day `now` falls on where the reader is, `YYYY-MM-DD`, the day an age is counted to.
export const localDayOf = (now: Date): string =>
  `${now.getFullYear()}-${twoDigits(now.getMonth() + 1)}-${twoDigits(now.getDate())}`

type DeathWordsProps = { deathday: string; age: number | null }

// The day they died, with their age then where it is known; null for a day that is no day.
const deathWordsOf = ({ deathday, age }: DeathWordsProps): string | null => {
  const died = dayWordsOf(deathday)
  if (died === null) return null
  return age === null ? PERSON_COPY.died(died) : PERSON_COPY.diedAged({ day: died, age })
}

type LastWordsOfProps = { deathday: string | null; age: number | null }

// What follows their birth: their age now, or the day they died; null where neither is known.
const lastWordsOf = ({ deathday, age }: LastWordsOfProps): string | null => {
  if (deathday !== null) return deathWordsOf({ deathday, age })
  return age === null ? null : PERSON_COPY.yearsOld(age)
}

type LifeLineOfProps = { profile: PersonProfile | null; today: string }

/**
 * When and where they were born, then their age now or the day they died and their age then:
 * "Born November 21, 2000 in Santa Monica, California, USA · 25 years old". A part TMDB leaves
 * out is left out; null with no birthday.
 */
export const lifeLineOf = ({ profile, today }: LifeLineOfProps): string | null => {
  const birthday = profile?.birthday ?? null
  const born = birthday === null ? null : dayWordsOf(birthday)
  if (profile === null || born === null) return null
  const place = profile.placeOfBirth ? PERSON_COPY.bornIn(profile.placeOfBirth) : ''
  const birth = `${PERSON_COPY.born(born)}${place}`
  const age = ageOn({ birthday, on: profile.deathday ?? today })
  const last = lastWordsOf({ deathday: profile.deathday, age })
  return [birth, last].filter((part): part is string => part !== null).join(SEPARATOR)
}

type ShownFilmographyProps = {
  entries: readonly FilmographyEntry[]
  // The one kind of work shown; null for every kind.
  department: FilmographyDepartment | null
  isSelfShown: boolean
}

/**
 * The entries shown, in their order, each with only its credits in `department`; an entry left
 * with none is dropped. Credits as themselves go unless `isSelfShown`.
 */
export const shownFilmography = ({
  entries,
  department,
  isSelfShown,
}: ShownFilmographyProps): FilmographyEntry[] =>
  entries.flatMap((entry) => {
    const credits = entry.credits.filter(
      (credit) =>
        (isSelfShown || !credit.isSelf) &&
        (department === null || credit.department === department),
    )
    return credits.length > 0 ? [{ ...entry, credits }] : []
  })

/**
 * Whether every credit is an appearance as themselves. Hiding those would leave nothing, so
 * then they show from the start.
 */
export const isOnlySelf = (entries: readonly FilmographyEntry[]): boolean =>
  shownFilmography({ entries, department: null, isSelfShown: false }).length === 0

type OpeningFilmographyProps = Omit<ShownFilmographyProps, 'isSelfShown'>

// The entries a page opens on: appearances as themselves are hidden unless they are all there is.
export const openingFilmography = ({
  entries,
  department,
}: OpeningFilmographyProps): FilmographyEntry[] =>
  shownFilmography({ entries, department, isSelfShown: isOnlySelf(entries) })

/**
 * How many titles Raven holds of those the filmography opens on, every kind of work among them,
 * so the count over their name matches the On Raven marks under it.
 */
export const heldOnOpening = (entries: readonly FilmographyEntry[]): number =>
  openingFilmography({ entries, department: null }).filter((entry) => entry.item !== null).length

type CreditGroupRule = { title: string; jobs: ReadonlySet<CreditJob> }

// The groups raven's own titles credit a person in, in page order.
export const CREDIT_GROUPS: readonly CreditGroupRule[] = [
  { title: PERSON_COPY.groups.acting, jobs: ACTING_JOBS },
  { title: PERSON_COPY.groups.directing, jobs: new Set([CREDIT_JOBS.director]) },
  { title: PERSON_COPY.groups.writing, jobs: new Set([CREDIT_JOBS.writer, CREDIT_JOBS.creator]) },
  { title: PERSON_COPY.groups.producing, jobs: new Set([CREDIT_JOBS.producer]) },
]

// One title raven holds that credits a person, with their job and part in it.
export type PersonCredit = PersonDetails['credits'][number]

export type CreditGroup = { title: string; credits: PersonCredit[] }

// Credits by group, each title once a group, newest first as the server lists them; a group with none is left out.
export const creditGroupsOf = (credits: readonly PersonCredit[]): CreditGroup[] =>
  CREDIT_GROUPS.map((group) => ({
    title: group.title,
    credits: credits
      .filter((credit) => group.jobs.has(credit.job))
      .filter(
        (credit, index, all) =>
          all.findIndex((other) => other.item.id === credit.item.id) === index,
      ),
  })).filter((group) => group.credits.length > 0)

/**
 * The line over their name: what they are known for and how many of their titles raven holds,
 * once TMDB's filmography is in, counted as it opens so it matches the On Raven marks; until
 * then, how many credits raven's own titles give them. Null with nothing to say.
 */
export const personEyebrowOf = (person: PersonDetails): string | null => {
  if (person.filmography.state === FILMOGRAPHY_STATES.ready) {
    const held = heldOnOpening(person.filmography.entries)
    const parts = [
      person.profile?.knownFor ?? null,
      held > 0 ? PERSON_COPY.titlesOnRaven(held) : null,
    ].filter((part): part is string => part !== null)
    return parts.length > 0 ? parts.join(SEPARATOR) : null
  }
  const count = creditGroupsOf(person.credits).reduce((sum, group) => sum + group.credits.length, 0)
  return count > 0 ? PERSON_COPY.inYourLibraries(count) : null
}

// What a search by name says of the people it finds, in every client's words.
export const PEOPLE_SEARCH_COPY = {
  title: 'People',
  jobs: {
    [FILMOGRAPHY_DEPARTMENTS.acting]: JOB_NAMES.cast,
    [FILMOGRAPHY_DEPARTMENTS.directing]: JOB_NAMES.director,
    [FILMOGRAPHY_DEPARTMENTS.producing]: JOB_NAMES.producer,
  } as const satisfies Record<SearchedDepartment, string>,
  shelves: {
    [FILMOGRAPHY_DEPARTMENTS.acting]: (name: string) => `Starring ${name}`,
    [FILMOGRAPHY_DEPARTMENTS.directing]: (name: string) => `Directed by ${name}`,
    [FILMOGRAPHY_DEPARTMENTS.producing]: (name: string) => `Produced by ${name}`,
  } as const satisfies Record<SearchedDepartment, (name: string) => string>,
  titles: (count: number) => plural({ n: count, one: 'title', many: 'titles' }),
  seeAll: 'See all',
  seeAllOf: (count: number) => `See all ${count}`,
} as const

// The people a search found who act in, direct or produce a title; none until it answers.
export const searchedPeopleOf = (found: readonly PersonMatch[] | undefined): PersonMatch[] =>
  (found ?? []).filter(({ work }) => work.length > 0)

type JobLineOfProps = Pick<PersonMatch, 'work'>

// What a person does on Raven's titles, the most of it first: "Actor, director, producer".
export const jobLineOf = ({ work }: JobLineOfProps): string =>
  work
    .map(({ department }) => PEOPLE_SEARCH_COPY.jobs[department])
    .map((job, index) => (index === 0 ? job : job.toLowerCase()))
    .join(', ')

type SearchedDepartmentOfProps = Pick<PersonMatch, 'work'>

// The work a search's match is best known for, which is listed first; acting for one with none.
export const searchedDepartmentOf = ({ work }: SearchedDepartmentOfProps): FilmographyDepartment =>
  work[0]?.department ?? FILMOGRAPHY_DEPARTMENTS.acting

// A person a search found as a cast row's member, what they do in place of a role.
export const searchedMemberOf = (person: PersonMatch): CastMember => ({
  personId: person.id,
  name: person.name,
  roles: [jobLineOf(person)],
  department: searchedDepartmentOf(person),
  photoVersion: person.photoVersion,
})

// How many of the people a search found have their titles listed under them: the best matches.
const PEOPLE_WITH_SHELVES = 3

// A person's titles in one kind of work, as a shelf: "Directed by Christopher Nolan".
export type WorkShelf = Pick<PersonWork, 'titles' | 'items'> & {
  key: string
  personId: number
  department: SearchedDepartment
  title: string
  // The words of the way to their page, which count the titles where there are more than it holds.
  seeAll: string
}

// The best matches' titles, a shelf for each kind of work, the kind they do most first.
export const workShelvesOf = (people: readonly PersonMatch[]): WorkShelf[] =>
  people.slice(0, PEOPLE_WITH_SHELVES).flatMap(({ id, name, work }) =>
    work.map(({ department, titles, items }) => ({
      key: `person:${id}:${department}`,
      personId: id,
      department,
      title: PEOPLE_SEARCH_COPY.shelves[department](name),
      titles,
      seeAll:
        titles > items.length ? PEOPLE_SEARCH_COPY.seeAllOf(titles) : PEOPLE_SEARCH_COPY.seeAll,
      items,
    })),
  )
