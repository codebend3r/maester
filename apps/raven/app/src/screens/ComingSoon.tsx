import {
  type AccountNames,
  type HeldTitles,
  LIBRARY_VIEWS,
  type LibraryView,
  type MemberRequest,
  REQUESTS_COPY,
  REQUESTS_PAGES,
  type RequestsListPage,
  type RequestsPage,
  type TitleHolding,
  type TitleRequestAsk,
  type TitleRequests,
  type Upcoming,
  type UpcomingDetails,
  type UpcomingSearch,
  type UpcomingTitle,
  accountNamesOf,
  askOf,
  pagesFor,
  requestKeyOf,
  requestsLineOf,
  requestsOn,
  upcomingTitlesOf,
} from '@raven/core'
import { useSearch } from '@raven/ui/headless'
import type { IconName } from '@raven/ui/iconDrawings'
import { type UseQueryResult, useQueries, useQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useState } from 'react'

import { useOwnerId } from '@/account/useOwnerId'
import { Grid, SearchField, ToolButton } from '@/layouts'
import { type PageNotice, loadingNotice, wordsNotice } from '@/layouts/loadingKit'
import { SEARCH_SIZES } from '@/layouts/searchKit'
import { useGoBack } from '@/layouts/useGoBack'
import type { Pictures, ShelfCard } from '@/queries/cards'
import type { GridSection } from '@/queries/libraryGrid'
import {
  type RequestDetails,
  everyoneSectionsOf,
  requestSectionsOf,
  searchSectionsOf,
  upcomingSectionsOf,
} from '@/queries/upcomingCards'
import type { AppQueries } from '@/queries/useAppQueries'
import { ServerScreen } from '@/screens/ServerScreen'
import { usePictures } from '@/queries/usePictures'
import { hrefOf } from '@/routes'
import { APP_ICONS } from '@/theme/icons'

// Each page's icon on the button that opens it.
const PAGE_ICONS = {
  [REQUESTS_PAGES.discover]: APP_ICONS.calendar,
  [REQUESTS_PAGES.pending]: APP_ICONS.download,
  [REQUESTS_PAGES.added]: APP_ICONS.check,
  [REQUESTS_PAGES.everyone]: APP_ICONS.list,
} as const satisfies Record<RequestsPage, IconName>

// What the screen shows: one of the pages, or what a search found, which stands in for every page while it holds a query.
const VIEW_KEYS = { ...REQUESTS_PAGES, search: 'search' } as const

type ViewKey = (typeof VIEW_KEYS)[keyof typeof VIEW_KEYS]

// What a view reads and draws from.
type ViewReads = Pictures & {
  upcoming: UseQueryResult<Upcoming>
  requests: UseQueryResult<TitleRequests>
  everyone: UseQueryResult<MemberRequest[]>
  found: UseQueryResult<UpcomingSearch>
  details: RequestDetails
  held: HeldTitles
  names: AccountNames
}

// A view as the grid draws it: its cards, how they are laid out, the line under the title, and what stands in for no cards.
type ViewBody = {
  sections: GridSection[]
  view: LibraryView
  line: string | null
  // What the view says while it is read, once it failed, and when it holds nothing.
  words: { reading: string; failed: string; none: string }
  read: Pick<UseQueryResult, 'isPending' | 'error'>
}

// What the posters a view shows are read from: Discover's shelves, and what a search found.
type ShownReads = { upcoming: Upcoming | undefined; found: UpcomingSearch | undefined }

type ViewPlan = {
  // The page's name on the line under the buttons; null for a search, whose results belong to no page.
  pageName: string | null
  // The titles on screen as posters that may wear the requested check, each read for its holding.
  heldTitlesOf: (reads: ShownReads) => readonly UpcomingTitle[]
  // The requested titles on screen as posters, each read from the title's own details.
  asksOf: (list: TitleRequests | undefined) => TitleRequestAsk[]
  bodyOf: (reads: ViewReads) => ViewBody
}

const noTitles = (): UpcomingTitle[] => []

const noAsks = (): TitleRequestAsk[] => []

// The Pending or Requests Added page: the caller's titles as posters, each read from its own details.
const requestsPlan = (page: RequestsListPage): ViewPlan => ({
  pageName: REQUESTS_COPY.pages[page],
  heldTitlesOf: noTitles,
  asksOf: (list) => requestsOn({ page, list }).map(askOf),
  bodyOf: (reads) => ({
    sections: requestSectionsOf({
      page,
      list: reads.requests.data,
      details: reads.details,
      api: reads.api,
      headersFor: reads.headersFor,
    }),
    view: LIBRARY_VIEWS.grid,
    line:
      page === REQUESTS_PAGES.pending && reads.requests.data !== undefined
        ? REQUESTS_COPY.request.left(reads.requests.data.budget)
        : null,
    words: {
      reading: REQUESTS_COPY.requests.reading,
      failed: REQUESTS_COPY.requests.failed,
      none: REQUESTS_COPY.requests.none[page],
    },
    read: reads.requests,
  }),
})

// Each view: its name, what it reads, and its body from what the screen read.
const VIEW_PLANS = {
  [VIEW_KEYS.discover]: {
    pageName: REQUESTS_COPY.pages.discover,
    heldTitlesOf: ({ upcoming }) => upcomingTitlesOf(upcoming),
    asksOf: noAsks,
    bodyOf: (reads) => ({
      sections:
        reads.upcoming.data === undefined
          ? []
          : upcomingSectionsOf({
              upcoming: reads.upcoming.data,
              list: reads.requests.data,
              held: reads.held,
              api: reads.api,
              headersFor: reads.headersFor,
            }),
      view: LIBRARY_VIEWS.grid,
      line: REQUESTS_COPY.intro,
      words: { reading: REQUESTS_COPY.loading, failed: '', none: REQUESTS_COPY.empty },
      read: reads.upcoming,
    }),
  },
  [VIEW_KEYS.pending]: requestsPlan(REQUESTS_PAGES.pending),
  [VIEW_KEYS.added]: requestsPlan(REQUESTS_PAGES.added),
  [VIEW_KEYS.everyone]: {
    pageName: REQUESTS_COPY.pages.everyone,
    heldTitlesOf: noTitles,
    asksOf: noAsks,
    bodyOf: (reads) => ({
      sections: everyoneSectionsOf({ requests: reads.everyone.data ?? [], names: reads.names }),
      view: LIBRARY_VIEWS.list,
      line: null,
      words: {
        reading: REQUESTS_COPY.everyone.reading,
        failed: REQUESTS_COPY.everyone.failed,
        none: REQUESTS_COPY.everyone.none,
      },
      read: reads.everyone,
    }),
  },
  [VIEW_KEYS.search]: {
    pageName: null,
    heldTitlesOf: ({ found }) => found?.titles ?? [],
    asksOf: noAsks,
    bodyOf: (reads) => ({
      sections: searchSectionsOf({
        found: reads.found.data?.titles ?? [],
        list: reads.requests.data,
        held: reads.held,
        api: reads.api,
        headersFor: reads.headersFor,
      }),
      view: LIBRARY_VIEWS.grid,
      line: REQUESTS_COPY.search.intro,
      words: {
        reading: REQUESTS_COPY.search.reading,
        failed: REQUESTS_COPY.search.failed,
        none: REQUESTS_COPY.search.none,
      },
      read: reads.found,
    }),
  },
} as const satisfies Record<ViewKey, ViewPlan>

// What stands in place of the cards: nothing with some, else the loading mark while they are read, why not, or that there are none.
const noticeOf = ({ sections, words, read }: ViewBody): PageNotice | null => {
  if (sections.length > 0) return null
  if (read.error !== null) return wordsNotice(`${words.failed}${read.error.message}`)
  return read.isPending ? loadingNotice(words.reading) : wordsNotice(words.none)
}

// A title's holding as it is read for its card: whether its downloader holds it, under the title's own key.
type HeldRead = { key: string; isHeld: boolean }

type HeldReads = readonly Pick<UseQueryResult<HeldRead>, 'data'>[]

// The keys of the titles whose downloader holds them, from each holding read's own answer.
const heldOf = (reads: HeldReads): HeldTitles =>
  new Set(reads.flatMap(({ data }) => (data !== undefined && data.isHeld ? [data.key] : [])))

type ServerComingSoonProps = { session: AppQueries }

const ServerComingSoon = ({ session }: ServerComingSoonProps) => {
  const { server, api, queries } = session
  const router = useRouter()
  const goBack = useGoBack()
  const ownerId = useOwnerId(session)
  const [page, setPage] = useState<RequestsPage>(REQUESTS_PAGES.discover)
  const search = useSearch()
  const viewKey: ViewKey = search.query === '' ? page : VIEW_KEYS.search
  const plan: ViewPlan = VIEW_PLANS[viewKey]
  const pictures = usePictures({ server, api })
  const upcoming = useQuery(queries.upcomingQuery)
  const requests = useQuery(queries.requestsQuery)
  const found = useQuery(queries.upcomingSearchQuery(search.query))
  // Only the owner is ever asked for every account's requests, and only on their page.
  const isEveryones = ownerId !== null && viewKey === VIEW_KEYS.everyone
  const everyone = useQuery({ ...queries.everyonesRequestsQuery, enabled: isEveryones })
  const members = useQuery(queries.membersQuery(isEveryones ? ownerId : null))
  const details: RequestDetails = useQueries({
    queries: plan.asksOf(requests.data).map((ask) => queries.upcomingDetailsQuery(ask)),
    combine: (titles) =>
      new Map(
        titles.flatMap(({ data }): [string, UpcomingDetails][] =>
          data === undefined ? [] : [[requestKeyOf(data), data]],
        ),
      ),
  })
  // Each shown title's holding, read once as the web's card reads it, so a title its downloader took on wears the check too.
  const held = useQueries({
    queries: plan.heldTitlesOf({ upcoming: upcoming.data, found: found.data }).map((title) => ({
      ...queries.requestHoldingQuery(title),
      refetchInterval: false,
      select: (holding: TitleHolding): HeldRead => ({
        key: requestKeyOf(title),
        isHeld: holding.status !== null,
      }),
    })),
    combine: heldOf,
  })
  const body =
    pictures === null
      ? null
      : plan.bodyOf({
          upcoming,
          requests,
          everyone,
          found,
          details,
          held,
          names: accountNamesOf(members.data),
          ...pictures,
        })

  return (
    <Grid
      hasPosterCaptions
      icon={null}
      jump={null}
      line={requestsLineOf([plan.pageName, body?.line ?? null])}
      notice={body === null ? loadingNotice(REQUESTS_COPY.loading) : noticeOf(body)}
      onBack={goBack}
      onOpen={({ target }: ShelfCard) => router.push(hrefOf(target))}
      search={
        <SearchField
          label={REQUESTS_COPY.search.label}
          search={search}
          size={SEARCH_SIZES.compact}
        />
      }
      sections={body?.sections ?? []}
      title={REQUESTS_COPY.title}
      toolbar={pagesFor(ownerId !== null).map((other) => (
        <ToolButton
          key={other}
          accessibilityLabel={REQUESTS_COPY.showPage(REQUESTS_COPY.pages[other])}
          icon={PAGE_ICONS[other]}
          // The page on screen is filled, as the web's chosen tab is; none while a search stands in for it.
          isOn={other === viewKey}
          label={REQUESTS_COPY.pages[other]}
          onPress={() => {
            // Opening a page leaves the search, whose results stand in for every page.
            search.searchFor('')
            setPage(other)
          }}
        />
      ))}
      view={body?.view ?? LIBRARY_VIEWS.grid}
    />
  )
}

/**
 * `/coming-soon`: the web's Requests, its tabs as pages a button apiece, as a library's are.
 * Discover is the popular titles TMDB says are out lately or on their way, a run of posters each
 * for movies, TV shows, documentaries and anime; Pending is the caller's requests, and the titles
 * the downloaders hold already, that are still on their way, under how many requests are left
 * today; Requests Added is those a library holds now or that have downloaded; and the owner has
 * All requests, every account's and whose each was, a row each. A card opens the title's own
 * page, or the title in its library once it is there. Its search box looks through every movie
 * and show on TMDB that no library holds, out already or still to come, and its results stand in
 * for the page while it holds a query. Each server gets a page of its own.
 */
export const ComingSoon = () => {
  return <ServerScreen>{({ session }) => <ServerComingSoon session={session} />}</ServerScreen>
}
