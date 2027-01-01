import {
  FILMOGRAPHY_STATES,
  type FilmographyDepartment,
  type FilmographyEntry,
  type PersonDetails,
  type FilmTab,
  filmTabsOf,
  filmsOpenOn,
} from '@raven/core'
import { type ComponentType, useMemo } from 'react'

import { PersonCareer } from '@/components/PersonCareer'
import { PersonCredits } from '@/components/PersonCredits'
import { QueryBody } from '@/components/QueryBody'
import type { Screen, SCREEN_KINDS } from '@/navigation/screens'
import { usePerson } from '@/queries/queries'

type PersonScreenProps = { screen: Screen<typeof SCREEN_KINDS.person> }

type PersonPageProps = PersonScreenProps & { person: PersonDetails }

type PersonViewProps = PersonPageProps & {
  entries: readonly FilmographyEntry[]
  tabs: readonly FilmTab[]
  // The kind of work the films open on; null with no filmography to show.
  opensOn: FilmographyDepartment | null
}

const CareerView = ({ person, screen, entries, tabs, opensOn }: PersonViewProps) =>
  opensOn !== null && (
    <PersonCareer
      person={person}
      entries={entries}
      tabs={tabs}
      opensOn={opensOn}
      leftFrom={screen.leftFrom}
    />
  )

// What the page shows: their whole filmography, or what the libraries hold of theirs without one.
const PAGE_VIEWS = { career: 'career', credits: 'credits' } as const

type PageView = (typeof PAGE_VIEWS)[keyof typeof PAGE_VIEWS]

const PERSON_PAGES = {
  [PAGE_VIEWS.career]: CareerView,
  [PAGE_VIEWS.credits]: PersonCredits,
} as const satisfies Record<PageView, ComponentType<PersonViewProps>>

const NO_ENTRIES: readonly FilmographyEntry[] = []

const PersonPage = ({ person, screen }: PersonPageProps) => {
  const { filmography } = person
  const entries = filmography.state === FILMOGRAPHY_STATES.ready ? filmography.entries : NO_ENTRIES
  const tabs = useMemo(() => filmTabsOf(entries), [entries])
  const opensOn = filmsOpenOn({ tabs, asked: screen.department })
  const View = PERSON_PAGES[opensOn === null ? PAGE_VIEWS.credits : PAGE_VIEWS.career]
  return <View person={person} screen={screen} entries={entries} tabs={tabs} opensOn={opensOn} />
}

/**
 * Someone's page: who they are, then everything TMDB credits them on, as their career timeline or
 * as their films by kind of work; what the libraries hold of theirs until that is read, or where
 * TMDB cannot be reached.
 */
export const PersonScreen = ({ screen }: PersonScreenProps) => {
  const person = usePerson(screen.personId)
  return (
    <QueryBody query={person}>
      {person.data !== undefined && <PersonPage person={person.data} screen={screen} />}
    </QueryBody>
  )
}
