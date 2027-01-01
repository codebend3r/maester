import {
  REQUESTS_COPY,
  REQUESTS_PAGES,
  type RequestsListPage,
  type RequestsPage,
  type TitleRequest,
  type TitleRequests,
  accountNamesOf,
  askOf,
  pagesFor,
  requestKeyOf,
  requestsLineOf,
  requestsOn,
  upcomingTitlesOf,
} from '@raven/core'
import { useSearch } from '@raven/ui/search'
import { useQuery } from '@tanstack/react-query'
import { type ComponentType, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'

import { useAccountDateFormat } from '@/account/accountData'
import { ActionButton } from '@/components/ActionButton'
import { QueryBody } from '@/components/QueryBody'
import { RequestPoster } from '@/components/RequestPoster'
import { SearchBox } from '@/components/SearchBox'
import { Shelf, type ShelfLink } from '@/components/Shelf'
import { Message } from '@/components/StatusViews'
import { useNavigation } from '@/navigation/navigation'
import { type Screen, SCREEN_KINDS } from '@/navigation/screens'
import {
  upcomingDetailsQuery,
  useEveryonesRequests,
  useHeldTitles,
  useIsOwner,
  useMembers,
  useRequests,
  useUpcoming,
  useUpcomingSearch,
} from '@/queries/queries'
import {
  type RequestShelf,
  everyoneRowsOf,
  requestCardOf,
  searchShelvesOf,
  upcomingShelvesOf,
} from '@/requests/requestModels'
import { COLOURS, FONT_SIZES, RADII, SPACE } from '@/theme/tokens'

// What the screen shows under its buttons: one of the pages, or what a search found in place of them.
const VIEW_KEYS = { ...REQUESTS_PAGES, search: 'search' } as const

type ViewKey = (typeof VIEW_KEYS)[keyof typeof VIEW_KEYS]

type ShelfLinkOfProps = { shelf: RequestShelf; open: (screen: Screen) => void }

// The way from one of Discover's headings to its shelf's own page; none for a run with no heading.
const shelfLinkOf = ({ shelf: { shelf, title }, open }: ShelfLinkOfProps): ShelfLink | null =>
  shelf === null || title === null
    ? null
    : {
        words: REQUESTS_COPY.shelfPage.seeAll,
        said: REQUESTS_COPY.shelfPage.open(title),
        onPress: () => open({ kind: SCREEN_KINDS.requestShelf, shelf, leftFrom: null }),
      }

type ShelvesProps = {
  shelves: RequestShelf[]
  // What stands in for shelves when there are none.
  none: string
}

// Shelves of posters, or the line that there are none.
const Shelves = ({ shelves, none }: ShelvesProps) => {
  const open = useNavigation((state) => state.open)
  return (
    <>
      {shelves.length === 0 && <Message message={none} />}
      {shelves.length > 0 && (
        <View style={styles.shelves}>
          {shelves.map((shelf) => (
            <Shelf key={shelf.key} title={shelf.title} link={shelfLinkOf({ shelf, open })}>
              {shelf.cards.map((card) => (
                <RequestPoster key={card.key} card={card} />
              ))}
            </Shelf>
          ))}
        </View>
      )}
    </>
  )
}

type PageProps = {
  // What the search box holds, which only the search's results read.
  query: string
}

// Discover: what TMDB says is out lately or on its way, a shelf each for movies, TV shows, documentaries and anime.
const DiscoverPage = () => {
  const upcoming = useUpcoming()
  const requests = useRequests()
  const held = useHeldTitles(upcomingTitlesOf(upcoming.data))
  const shelves =
    upcoming.data === undefined
      ? []
      : upcomingShelvesOf({ upcoming: upcoming.data, list: requests.data, held })
  return (
    <QueryBody query={upcoming}>
      <Shelves shelves={shelves} none={REQUESTS_COPY.empty} />
    </QueryBody>
  )
}

// What a search of every movie and show found, in place of the page it was typed on.
const SearchPage = ({ query }: PageProps) => {
  const found = useUpcomingSearch(query)
  const requests = useRequests()
  const titles = found.data?.titles ?? []
  const held = useHeldTitles(titles)
  return (
    <QueryBody query={found}>
      <Shelves
        shelves={searchShelvesOf({ found: titles, list: requests.data, held })}
        none={REQUESTS_COPY.search.none}
      />
    </QueryBody>
  )
}

type RequestedPosterProps = { request: TitleRequest }

// One of the caller's requests as a poster, read from its title's own details.
const RequestedPoster = ({ request }: RequestedPosterProps) => {
  const { data: details } = useQuery(upcomingDetailsQuery(askOf(request)))
  const dateFormat = useAccountDateFormat()
  return <RequestPoster card={requestCardOf({ request, dateFormat, details })} />
}

type RequestsListProps = { page: RequestsListPage }

// The caller's titles a page holds, newest first, as one run of posters.
const RequestsList = ({ page }: RequestsListProps) => {
  const requests = useRequests()
  const shown = requestsOn({ page, list: requests.data })
  return (
    <QueryBody query={requests}>
      {shown.length === 0 && <Message message={REQUESTS_COPY.requests.none[page]} />}
      {shown.length > 0 && (
        <Shelf title={null}>
          {shown.map((request) => (
            <RequestedPoster key={requestKeyOf(request)} request={request} />
          ))}
        </Shelf>
      )}
    </QueryBody>
  )
}

// Pending: the caller's requests, and the titles the downloaders hold, still on their way.
const PendingPage = () => <RequestsList page={REQUESTS_PAGES.pending} />

// Requests Added: the same titles once a library holds them or they have downloaded.
const AddedPage = () => <RequestsList page={REQUESTS_PAGES.added} />

// All requests, the owner's alone: every account's requests, a row each, whose each was and when.
const EveryonePage = () => {
  const open = useNavigation((state) => state.open)
  const everyone = useEveryonesRequests()
  const members = useMembers()
  const rows = everyoneRowsOf({
    requests: everyone.data ?? [],
    names: accountNamesOf(members.data),
  })
  return (
    <QueryBody query={everyone}>
      {rows.length === 0 && <Message message={REQUESTS_COPY.everyone.none} />}
      {rows.length > 0 && (
        <View style={styles.rows}>
          {rows.map((row) => (
            <Pressable
              key={row.key}
              accessibilityRole="button"
              accessibilityLabel={requestsLineOf([row.title, row.line]) ?? row.title}
              onPress={() => open(row.opens)}
              style={({ focused }) => [styles.row, focused && styles.rowFocused]}
            >
              <Text style={styles.rowTitle}>{row.title}</Text>
              {row.line !== null && <Text style={styles.rowLine}>{row.line}</Text>}
            </Pressable>
          ))}
        </View>
      )}
    </QueryBody>
  )
}

// What a view is: its body, the page name its line starts with (none for a search), and the rest of its line.
type RequestsView = {
  Page: ComponentType<PageProps>
  name: string | null
  lineOf: (list: TitleRequests | undefined) => string | null
}

const noLine = (): null => null

const REQUESTS_VIEWS = {
  [VIEW_KEYS.discover]: {
    Page: DiscoverPage,
    name: REQUESTS_COPY.pages.discover,
    lineOf: () => REQUESTS_COPY.intro,
  },
  [VIEW_KEYS.pending]: {
    Page: PendingPage,
    name: REQUESTS_COPY.pages.pending,
    // What is left of the day's requests, once the list is read.
    lineOf: (list) => (list === undefined ? null : REQUESTS_COPY.request.left(list.budget)),
  },
  [VIEW_KEYS.added]: { Page: AddedPage, name: REQUESTS_COPY.pages.added, lineOf: noLine },
  [VIEW_KEYS.everyone]: { Page: EveryonePage, name: REQUESTS_COPY.pages.everyone, lineOf: noLine },
  // A search's results belong to no page, so its line names none.
  [VIEW_KEYS.search]: { Page: SearchPage, name: null, lineOf: () => REQUESTS_COPY.search.intro },
} as const satisfies Record<ViewKey, RequestsView>

/**
 * Requests, as on every other Raven: Discover is what TMDB says is out lately or on its way, a
 * shelf each for movies, TV shows, documentaries and anime, whose heading opens the shelf's own
 * page; Pending is the viewer's requests still on their way; Requests Added those a library holds
 * now or that have downloaded; and the owner has All requests, every account's. A button apiece
 * opens each, the one on screen filled. The search box looks through every movie and show no
 * library holds, out already or still to come, and its results stand in for the page while it holds
 * a query. A requested title wears a green check.
 */
export const RequestsScreen = () => {
  const [page, setPage] = useState<RequestsPage>(REQUESTS_PAGES.discover)
  const search = useSearch()
  const isSearching = search.query !== ''
  const isOwner = useIsOwner()
  const requests = useRequests()
  const view = REQUESTS_VIEWS[isSearching ? VIEW_KEYS.search : page]
  const line = requestsLineOf([view.name, view.lineOf(requests.data)])
  const { Page } = view

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          {REQUESTS_COPY.title}
        </Text>
        <View style={styles.tools}>
          {pagesFor(isOwner).map((other) => (
            <ActionButton
              key={other}
              label={REQUESTS_COPY.pages[other]}
              accessibilityLabel={REQUESTS_COPY.showPage(REQUESTS_COPY.pages[other])}
              // The page on screen is filled, as the web's chosen tab is; none while a search stands in for it.
              isOn={!isSearching && other === page}
              hasTVPreferredFocus={other === REQUESTS_PAGES.discover}
              onPress={() => {
                // Opening a page leaves the search, whose results stand in for every page.
                search.searchFor('')
                setPage(other)
              }}
            />
          ))}
          <SearchBox label={REQUESTS_COPY.search.label} search={search} />
        </View>
        {/* Under the buttons, so they stay put as the line changes from page to page. */}
        {line !== null && <Text style={styles.line}>{line}</Text>}
      </View>
      <Page query={search.query} />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  page: { gap: SPACE.large, paddingVertical: SPACE.edge },
  header: { gap: SPACE.medium, paddingHorizontal: SPACE.edge },
  title: { color: COLOURS.bark, fontSize: FONT_SIZES.hero },
  line: { color: COLOURS.lichen, fontSize: FONT_SIZES.body },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.medium, alignItems: 'center' },
  shelves: { gap: SPACE.large },
  rows: { gap: SPACE.small, paddingHorizontal: SPACE.edge },
  row: {
    gap: SPACE.small,
    paddingVertical: SPACE.medium,
    paddingHorizontal: SPACE.large,
    borderRadius: RADII.card,
    borderWidth: 3,
    borderColor: 'transparent',
    backgroundColor: COLOURS.moss,
  },
  rowFocused: { borderColor: COLOURS.leaf },
  rowTitle: { color: COLOURS.bark, fontSize: FONT_SIZES.body, fontWeight: '600' },
  rowLine: { color: COLOURS.lichen, fontSize: FONT_SIZES.small },
})
