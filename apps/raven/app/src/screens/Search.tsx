import { isString } from '@raven/core'
import { isSearchRead, useSearch } from '@raven/ui/headless'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'

import { libraryShelvesOf } from '@/queries/homeShelves'
import { peopleShelvesOf } from '@/queries/peopleShelves'
import { type AppQueries, useAppQueries } from '@/queries/useAppQueries'
import { usePictures } from '@/queries/usePictures'
import { SearchLayout, Shelf } from '@/layouts'
import { type PageNotice, loadingNotice, wordsNotice } from '@/layouts/loadingKit'
import type { ShelfOpened } from '@/layouts/shelfKit'
import { useGoBack } from '@/layouts/useGoBack'
import { APP_ROUTE_PARAMS, APP_ROUTES, ROUTE_TARGETS, hrefOf } from '@/routes'
import { SEARCH_COPY } from '@/screens/copy'

type ServerSearchProps = { session: AppQueries; asked: string }

const ServerSearch = ({ session, asked }: ServerSearchProps) => {
  const { server, api, queries } = session
  const router = useRouter()
  const goBack = useGoBack()
  const search = useSearch({ initial: asked })
  const { query } = search
  const isAsked = query !== ''
  // An empty query is a skipToken: a cleared box asks the server nothing.
  const results = useQuery(queries.homeSearchQuery(query))
  const people = useQuery(queries.peopleSearchQuery(query))
  const libraries = useQuery(queries.librariesQuery)
  const pictures = usePictures({ server, api })

  // The people come under the titles, so they wait for them rather than being pushed down the page.
  const shelves =
    !isAsked || results.isPending || libraries.isPending || pictures === null
      ? []
      : [
          ...libraryShelvesOf({
            rows: results.data ?? [],
            libraries: libraries.data ?? [],
            ...pictures,
          }),
          ...peopleShelvesOf({ found: people.data, ...pictures }),
        ]
  const notice = ((): PageNotice | null => {
    if (!isAsked) return null
    const failure = results.error ?? libraries.error
    if (failure !== null) return wordsNotice(failure.message)
    if (shelves.length > 0) return null
    const isRead =
      isSearchRead({ titles: results, people }) && libraries.isSuccess && pictures !== null
    return isRead
      ? wordsNotice(SEARCH_COPY.nothingMatches(query))
      : loadingNotice(SEARCH_COPY.searching)
  })()

  const open = ({ target }: ShelfOpened) => router.push(hrefOf(target))

  // The library opens on the search, so it lists every match, not only the shelf's.
  const openLibrary = (libraryId: number) =>
    router.push(hrefOf({ kind: ROUTE_TARGETS.library, libraryId, query }))

  return (
    <SearchLayout
      label={SEARCH_COPY.label}
      notice={notice}
      onBack={goBack}
      search={search}
      title={SEARCH_COPY.title}
    >
      {shelves.map((shelf) => (
        <Shelf
          key={shelf.key}
          onOpen={open}
          onOpenContinue={() => router.push(APP_ROUTES.continueWatching)}
          onOpenLibrary={openLibrary}
          shelf={shelf}
        />
      ))}
    </SearchLayout>
  )
}

/**
 * `/search`: the search through every library, as the web's Home searches. It asks once
 * typing pauses, or at once when the keyboard sends it, and shows a shelf for each library
 * holding a match, in the libraries' order, then the people whose names match and the titles
 * they act in, direct and produce; a library shelf's See all opens the library on the search,
 * and a person's shelf's opens their page; `?q=` opens it on a search a header's field ran.
 * Each server gets a search of its own.
 */
export const Search = () => {
  const session = useAppQueries()
  const query = useLocalSearchParams()[APP_ROUTE_PARAMS.query]
  return (
    session !== null && (
      <ServerSearch
        key={session.server.id}
        asked={isString(query) ? query : ''}
        session={session}
      />
    )
  )
}
