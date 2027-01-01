import {
  type FilmographyDepartment,
  type PersonDetails,
  isFilmographyDepartment,
  routeIdOf,
  routeState,
} from '@raven/core'
import { KeyedView } from '@raven/ui/headless'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'

import { ItemLayout } from '@/layouts'
import { useGoBack } from '@/layouts/useGoBack'
import type { Pictures } from '@/queries/cards'
import { personPageOf } from '@/queries/personPage'
import { type AppQueries, useAppQueries } from '@/queries/useAppQueries'
import { usePictures } from '@/queries/usePictures'
import { APP_ROUTE_PARAMS, type RouteTarget, hrefOf } from '@/routes'
import { PERSON_SCREEN_COPY } from '@/screens/copy'
import { type RouteViewProps, routeViewOf, routeViewsOf } from '@/screens/routeView'
import { useToday } from '@/screens/useToday'

type ReadyPersonProps = {
  session: AppQueries
  person: PersonDetails
  // The work their name was pressed for; null where the address names none.
  asked: FilmographyDepartment | null
  pictures: Pictures
  onOpen: (target: RouteTarget) => void
  onBack: () => void
}

/**
 * A person once read, laid out as an item's page: who they are, then their filmography, each
 * title raven does not hold wearing the green check once it is requested.
 */
const ReadyPerson = ({ session, person, asked, pictures, onOpen, onBack }: ReadyPersonProps) => {
  const list = useQuery(session.queries.requestsQuery)
  const today = useToday()
  return (
    <ItemLayout
      rating={null}
      marks={[]}
      actions={[]}
      isPlayPending={false}
      links={[]}
      onBack={onBack}
      onOpen={onOpen}
      page={personPageOf({ person, list: list.data, asked, today, ...pictures })}
    />
  )
}

const PERSON_VIEWS = routeViewsOf(ReadyPerson)

type ServerPersonProps = Pick<ReadyPersonProps, 'session' | 'asked'> & { id: number | null }

/**
 * The person the address names on the server in use, asked for again while the server says
 * their filmography is on its way.
 */
const ServerPerson = ({ session, id, asked }: ServerPersonProps) => {
  const router = useRouter()
  const onBack = useGoBack()
  const person = useQuery(session.queries.personQuery(id))
  const pictures = usePictures(session)
  const view = routeViewOf({
    page: routeState({ id, query: person }),
    pictures,
    copy: PERSON_SCREEN_COPY,
    onBack,
    ready: ({ data, pictures: shown }) => ({
      session,
      person: data,
      asked,
      pictures: shown,
      onOpen: (target: RouteTarget) => router.push(hrefOf(target)),
      onBack,
    }),
  })
  return <KeyedView<RouteViewProps<ReadyPersonProps>> view={view} views={PERSON_VIEWS} />
}

/**
 * `/people/[id]`: a person the cast and crew of a title name, at the path raven web keeps them,
 * as the web's person page: their photo, what they are known for, when and where they were born,
 * their biography, then everything TMDB credits them on, as a career timeline or, by the switch
 * beside it, as films by kind of work, opened on the work `?credits=` names. A title Raven holds
 * opens its page; one it does not opens its own Requests page, and is checked once requested.
 */
export const Person = () => {
  const params = useLocalSearchParams()
  const id = routeIdOf(params[APP_ROUTE_PARAMS.id])
  const credits = params[APP_ROUTE_PARAMS.credits]
  const asked = isFilmographyDepartment(credits) ? credits : null
  const session = useAppQueries()
  return (
    session !== null && (
      <ServerPerson
        key={`${session.server.id}:${id ?? ''}`}
        asked={asked}
        id={id}
        session={session}
      />
    )
  )
}
