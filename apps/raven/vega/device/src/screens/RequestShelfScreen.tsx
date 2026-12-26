import { REQUESTS_COPY, type RequestTitleCard, askOf, upcomingShelfCardsOf } from '@raven/core'
import { useQuery } from '@tanstack/react-query'
import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { FlatList, StyleSheet, Text, View } from 'react-native'

import { ActionButton } from '@/components/ActionButton'
import { QueryBody } from '@/components/QueryBody'
import { RequestPoster } from '@/components/RequestPoster'
import { Message } from '@/components/StatusViews'
import { VEGA_COPY } from '@/copy'
import { useNavigation } from '@/navigation/navigation'
import { type Screen, SCREEN_KINDS } from '@/navigation/screens'
import { requestHoldingQuery, useRequests, useUpcomingShelf } from '@/queries/queries'
import { QUERY_STATUSES } from '@/queries/queryStatus'
import { titleCardOf } from '@/requests/requestModels'
import { useRequestsFilter } from '@/requests/requestsFilter'
import { type ShelfRow, isEndNear, openingCardOf, shelfRowsOf } from '@/requests/shelfRows'
import { COLOURS, FONT_SIZES, POSTER_GRID, RADII, REQUEST_POSTER, SPACE } from '@/theme/tokens'

const { columns } = POSTER_GRID

// The rows drawn as the page opens, which fill the screen; the rest are drawn as the remote nears them.
const FIRST_ROWS = 3

// The places in a row, for the stand-ins of one on its way.
const PLACES = Array.from({ length: columns }, (_, place) => place)

type FocusCard = (index: number) => void

type LeaveCard = (cardKey: string) => void

type ShelfPosterProps = {
  card: RequestTitleCard
  index: number
  isOpening: boolean
  onFocusCard: FocusCard
  onLeaveCard: LeaveCard
}

// A title of the shelf, which reads for itself whether its downloader holds it, as the web's card does.
const ShelfPoster = ({ card, index, isOpening, onFocusCard, onLeaveCard }: ShelfPosterProps) => {
  const holding = useQuery(requestHoldingQuery(askOf(card.title)))
  const isHeld = holding.data !== undefined && holding.data.status !== null
  return (
    <RequestPoster
      card={titleCardOf({ ...card, isRequested: card.isRequested || isHeld })}
      hasTVPreferredFocus={isOpening}
      onFocus={() => onFocusCard(index)}
      onLeave={() => onLeaveCard(card.key)}
    />
  )
}

type PosterRowProps = {
  row: ShelfRow
  // The card the remote starts on; null once it has been anywhere.
  openingKey: string | null
  onFocusCard: FocusCard
  onLeaveCard: LeaveCard
}

// Drawn again only when the cards or the requests are read again, so moving the remote redraws none.
const PosterRow = memo(({ row, openingKey, onFocusCard, onLeaveCard }: PosterRowProps) => (
  <View style={styles.row}>
    {row.cards.map((card, place) => (
      <ShelfPoster
        key={card.key}
        card={card}
        index={row.start + place}
        isOpening={card.key === openingKey}
        onFocusCard={onFocusCard}
        onLeaveCard={onLeaveCard}
      />
    ))}
  </View>
))
PosterRow.displayName = 'PosterRow'

type LoadingMoreProps = { words: string }

// The next page on its way: a row of stand-ins with its words over them, which the remote never lands on.
const LoadingMore = ({ words }: LoadingMoreProps) => (
  <View>
    <View style={styles.row}>
      {PLACES.map((place) => (
        <View key={place} style={styles.ghost}>
          <View style={styles.ghostPoster} />
          <View style={[styles.bar, { width: POSTER_GRID.bars.name }]} />
          <View style={[styles.bar, { width: POSTER_GRID.bars.line }]} />
        </View>
      ))}
    </View>
    <View style={styles.over}>
      <Text style={styles.pill}>{words}</Text>
    </View>
  </View>
)

type RequestShelfScreenProps = { screen: Screen<typeof SCREEN_KINDS.requestShelf> }

/**
 * One of Discover's shelves on a page of its own, as every other Raven has it: every title, seven
 * posters to a row, the next page read by itself as the remote nears the last row. The remote
 * stays on its card as more arrive, and Back from a title's page lands on the card that opened it.
 * Hide requested is one choice for every shelf.
 */
export const RequestShelfScreen = ({ screen }: RequestShelfScreenProps) => {
  const { shelf, leftFrom } = screen
  const replace = useNavigation((state) => state.replace)
  const isHidingRequested = useRequestsFilter((state) => state.isHidingRequested)
  const setHidingRequested = useRequestsFilter((state) => state.setHidingRequested)
  // Whether the remote is still to be put on a card: only until it has been on one, or Hide requested was pressed.
  const [isOpening, setOpening] = useState(true)
  const [focusedAt, setFocusedAt] = useState(0)
  const titles = useUpcomingShelf(shelf)
  const { data, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = titles
  const { data: list } = useRequests()

  const { cards, isAllRequested } = useMemo(
    () => upcomingShelfCardsOf({ shelf, pages: data?.pages ?? [], list, isHidingRequested }),
    [shelf, data, list, isHidingRequested],
  )
  const rows = useMemo(() => shelfRowsOf({ cards, columns }), [cards])
  const openingAt = openingCardOf({ cards, leftFrom })
  const openingKey = isOpening ? (cards[openingAt]?.key ?? null) : null
  const cardCount = cards.length

  const canReadMore = hasNextPage && !isFetchingNextPage
  const isAtEnd = isEndNear({ cardCount, columns, focusedAt })
  // Asks again after each page while the end is still in reach, since hiding titles can leave it there.
  useEffect(() => {
    if (!isAtEnd || !canReadMore || isFetchNextPageError) return
    fetchNextPage().catch(() => undefined)
  }, [isAtEnd, canReadMore, isFetchNextPageError, fetchNextPage])

  const onFocusCard = useCallback(
    (index: number) => {
      setOpening(false)
      setFocusedAt(index)
      // A page that failed is asked for again by the remote's next move, so nothing under it has to change.
      const shouldRetry = isFetchNextPageError && canReadMore
      if (!shouldRetry || !isEndNear({ cardCount, columns, focusedAt: index })) return
      fetchNextPage().catch(() => undefined)
    },
    [isFetchNextPageError, canReadMore, cardCount, fetchNextPage],
  )

  const onLeaveCard = useCallback(
    (cardKey: string) => replace({ kind: SCREEN_KINDS.requestShelf, shelf, leftFrom: cardKey }),
    [replace, shelf],
  )

  // With every title so far hidden there is no card for the remote's next move to ask again from, so Retry stands in.
  const hasFailedBare = cardCount === 0 && isFetchNextPageError && !isFetchingNextPage
  const firstRead = {
    status: data === undefined ? titles.status : QUERY_STATUSES.success,
    refetch: titles.refetch,
  }
  const moreFailed = { status: QUERY_STATUSES.error, refetch: fetchNextPage }

  const { shelfPage } = REQUESTS_COPY
  return (
    <FlatList
      data={rows}
      keyExtractor={({ key }) => key}
      renderItem={({ item }) => (
        <PosterRow
          row={item}
          openingKey={openingKey}
          onFocusCard={onFocusCard}
          onLeaveCard={onLeaveCard}
        />
      )}
      // Enough to hold the card the page opens on, however far down it was left.
      initialNumToRender={Math.max(FIRST_ROWS, Math.floor(openingAt / columns) + FIRST_ROWS)}
      contentContainerStyle={styles.page}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.words}>
            <Text accessibilityRole="header" style={styles.title}>
              {REQUESTS_COPY.shelves[shelf]}
            </Text>
            <Text style={styles.line}>{shelfPage.intros[shelf]}</Text>
          </View>
          <ActionButton
            label={VEGA_COPY.requestShelf.toggle({
              words: shelfPage.hideRequested,
              isOn: isHidingRequested,
            })}
            isOn={isHidingRequested}
            onPress={() => {
              // The cards change under the button, and none of the new ones takes the remote off it.
              setOpening(false)
              setFocusedAt(0)
              setHidingRequested(!isHidingRequested)
            }}
          />
        </View>
      }
      ListEmptyComponent={
        <QueryBody query={hasFailedBare ? moreFailed : firstRead}>
          {!hasNextPage && (
            <Message message={isAllRequested ? shelfPage.allRequested : REQUESTS_COPY.empty} />
          )}
        </QueryBody>
      }
      ListFooterComponent={
        <>
          {isFetchingNextPage && <LoadingMore words={shelfPage.loadingMore[shelf]} />}
          {cardCount > 0 && isFetchNextPageError && !isFetchingNextPage && (
            <Text style={styles.failed}>{VEGA_COPY.requestShelf.moreFailed}</Text>
          )}
        </>
      }
    />
  )
}

const styles = StyleSheet.create({
  page: { gap: POSTER_GRID.down, padding: SPACE.edge },
  header: { flexDirection: 'row', alignItems: 'center', gap: SPACE.large },
  words: { flex: 1, gap: SPACE.small },
  title: { color: COLOURS.bark, fontSize: FONT_SIZES.hero },
  line: { color: COLOURS.lichen, fontSize: FONT_SIZES.body },
  row: { flexDirection: 'row', gap: POSTER_GRID.across },
  ghost: { width: REQUEST_POSTER.width, gap: SPACE.small },
  ghostPoster: {
    ...REQUEST_POSTER,
    borderRadius: RADII.card,
    backgroundColor: COLOURS.canopy,
  },
  bar: {
    height: POSTER_GRID.bars.height,
    borderRadius: RADII.pill,
    backgroundColor: COLOURS.canopy,
  },
  over: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  pill: {
    paddingVertical: SPACE.medium,
    paddingHorizontal: SPACE.large,
    borderRadius: RADII.pill,
    backgroundColor: COLOURS.moss,
    color: COLOURS.bark,
    fontSize: FONT_SIZES.body,
    overflow: 'hidden',
  },
  failed: { color: COLOURS.lichen, fontSize: FONT_SIZES.body, textAlign: 'center' },
})
