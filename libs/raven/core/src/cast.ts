import {
  CREDIT_JOBS,
  type Credit,
  type CreditJob,
  FILMOGRAPHY_DEPARTMENTS,
  type FilmographyDepartment,
} from '@/contract'
import { unique } from '@/unique'

// A person once, with every role they have on this item.
export type CastMember = {
  personId: number
  name: string
  roles: string[]
  // The kind of work they are named for here, which their page opens its films on.
  department: FilmographyDepartment
  photoVersion: string | null
}

// How a page leads into its directors' names, and one of them read out alone as the link to their page.
export const DIRECTORS_COPY = {
  lead: 'Directed by',
  person: (name: string) => `Directed by ${name}`,
} as const

// What each job is called, on a credits row and beside a person a search found.
export const JOB_NAMES = {
  [CREDIT_JOBS.cast]: 'Actor',
  [CREDIT_JOBS.guest]: 'Guest star',
  [CREDIT_JOBS.director]: 'Director',
  [CREDIT_JOBS.writer]: 'Writer',
  [CREDIT_JOBS.creator]: 'Creator',
  [CREDIT_JOBS.producer]: 'Producer',
} as const satisfies Record<CreditJob, string>

// The kind of work each job is on a person's page.
const JOB_DEPARTMENTS = {
  [CREDIT_JOBS.cast]: FILMOGRAPHY_DEPARTMENTS.acting,
  [CREDIT_JOBS.guest]: FILMOGRAPHY_DEPARTMENTS.acting,
  [CREDIT_JOBS.director]: FILMOGRAPHY_DEPARTMENTS.directing,
  [CREDIT_JOBS.writer]: FILMOGRAPHY_DEPARTMENTS.writing,
  [CREDIT_JOBS.creator]: FILMOGRAPHY_DEPARTMENTS.writing,
  [CREDIT_JOBS.producer]: FILMOGRAPHY_DEPARTMENTS.producing,
} as const satisfies Record<CreditJob, FilmographyDepartment>

// Someone a title credits, by the id that opens their page and the work it opens on.
export type CreditedPerson = Pick<CastMember, 'personId' | 'name' | 'department'>

type PeopleInJobProps = { credits: readonly Credit[]; job: CreditJob }

// Who holds one job on a title, in billing order, each person once.
export const peopleInJob = ({ credits, job }: PeopleInJobProps): CreditedPerson[] =>
  credits
    .filter((credit) => credit.job === job)
    .filter(
      (credit, index, all) =>
        all.findIndex((other) => other.personId === credit.personId) === index,
    )
    .map(({ personId, name }) => ({ personId, name, department: JOB_DEPARTMENTS[job] }))

/**
 * Credits by person, in billing order: someone who acts and directs is one
 * entry, "Mark Kimball / Director". A crew role names the job in full
 * ("Screenplay") where TMDB gives one.
 */
export const castMembers = (credits: readonly Credit[]): CastMember[] => {
  const byPerson = credits.reduce((members, credit) => {
    const role = credit.role ?? JOB_NAMES[credit.job]
    const known = members.get(credit.personId)
    return members.set(credit.personId, {
      personId: credit.personId,
      name: credit.name,
      roles: unique([...(known?.roles ?? []), role]),
      department: known?.department ?? JOB_DEPARTMENTS[credit.job],
      photoVersion: known?.photoVersion ?? credit.photoVersion,
    })
  }, new Map<number, CastMember>())
  return [...byPerson.values()]
}

// What stands in for a person's photo: the first letters of the first two words of their name.
export const initialsOf = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.slice(0, 1).toUpperCase())
    .join('')
