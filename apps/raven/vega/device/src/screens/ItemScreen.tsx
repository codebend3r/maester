import {
  episodeNumberTag,
  type ItemChild,
  type ItemDetails,
  ITEM_TYPES,
  type ItemType,
  primaryVersion,
  steppedUserRating,
  USER_RATING_STEP,
} from '@raven/core'
import { type ComponentType, createElement } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'

import { ActionButton } from '@/components/ActionButton'
import { QueryBody } from '@/components/QueryBody'
import { VEGA_COPY } from '@/copy'
import { useNavigation } from '@/navigation/navigation'
import { type Screen, SCREEN_KINDS } from '@/navigation/screens'
import { useItem, useSetItemRating } from '@/queries/queries'
import { COLOURS, FONT_SIZES, SPACE } from '@/theme/tokens'

type DetailsProps = { item: ItemDetails }

// A movie's or an episode's Play, or Resume where it stopped, on the version Play starts.
const PlayActions = ({ item }: DetailsProps) => {
  const open = useNavigation((state) => state.open)
  const media = primaryVersion(item.versions)
  return (
    media !== undefined && (
      <ActionButton
        label={media.position > 0 ? VEGA_COPY.resume : VEGA_COPY.play}
        onPress={() => open({ kind: SCREEN_KINDS.player, media })}
        hasTVPreferredFocus
      />
    )
  )
}

/**
 * The viewer's own mark for the title, from 0 to 100: what it stands at, Lower and Higher a
 * step at a time, and Remove once there is one.
 */
const RatingActions = ({ item }: DetailsProps) => {
  const save = useSetItemRating(item.id)
  const rating = item.userRating ?? null
  const step = (by: number) => save.mutate(steppedUserRating({ rating, by }))
  return (
    <View style={styles.rating}>
      <Text style={styles.facts}>
        {rating === null ? VEGA_COPY.notRated : VEGA_COPY.yourRating(rating)}
      </Text>
      <View style={styles.ratingButtons}>
        <ActionButton
          label={VEGA_COPY.rateLower}
          accessibilityLabel={VEGA_COPY.rateLowerSaid}
          onPress={() => step(-USER_RATING_STEP)}
        />
        <ActionButton
          label={VEGA_COPY.rateHigher}
          accessibilityLabel={VEGA_COPY.rateHigherSaid}
          onPress={() => step(USER_RATING_STEP)}
        />
        {rating !== null && (
          <ActionButton label={VEGA_COPY.removeRating} onPress={() => save.mutate(null)} />
        )}
      </View>
    </View>
  )
}

type ChildrenByType = { [C in ItemChild as C['type']]: C }

type ChildType = keyof ChildrenByType

type ChildRowProps<T extends ChildType> = { child: ChildrenByType[T]; isFirst: boolean }

const SeasonRow = ({ child, isFirst }: ChildRowProps<typeof ITEM_TYPES.season>) => {
  const open = useNavigation((state) => state.open)
  return (
    <ActionButton
      label={child.title}
      onPress={() => open({ kind: SCREEN_KINDS.item, itemId: child.id })}
      hasTVPreferredFocus={isFirst}
    />
  )
}

// An episode row's words, as the device app's: "E02 · Low Tide", or the title alone without a number.
const episodeLabelOf = ({ episode, title }: ChildrenByType[typeof ITEM_TYPES.episode]): string =>
  [episode === null ? null : episodeNumberTag(episode), title]
    .filter((part): part is string => part !== null)
    .join(' · ')

const EpisodeRow = ({ child, isFirst }: ChildRowProps<typeof ITEM_TYPES.episode>) => {
  const open = useNavigation((state) => state.open)
  const { primary } = child
  return (
    primary !== null && (
      <ActionButton
        label={episodeLabelOf(child)}
        onPress={() => open({ kind: SCREEN_KINDS.player, media: primary })}
        hasTVPreferredFocus={isFirst}
      />
    )
  )
}

type ChildRows = { [T in ChildType]: ComponentType<ChildRowProps<T>> }

const CHILD_ROWS = {
  [ITEM_TYPES.season]: SeasonRow,
  [ITEM_TYPES.episode]: EpisodeRow,
} as const satisfies ChildRows

type ChildRowOfProps<T extends ChildType> = { type: T; props: ChildRowProps<T> }

const ChildRowOf = <T extends ChildType>({ type, props }: ChildRowOfProps<T>) => {
  // createElement keeps the map's entry and its props tied to the one `type`, which JSX loses.
  const rows: ChildRows = CHILD_ROWS
  return createElement(rows[type], props)
}

// A show's seasons, or a season's episodes, each a button to the next step.
const ChildActions = ({ item }: DetailsProps) => (
  <View style={styles.children}>
    {item.children.map((child, index) => (
      <ChildRowOf key={child.id} type={child.type} props={{ child, isFirst: index === 0 }} />
    ))}
  </View>
)

const ACTIONS = {
  [ITEM_TYPES.movie]: PlayActions,
  [ITEM_TYPES.episode]: PlayActions,
  [ITEM_TYPES.show]: ChildActions,
  [ITEM_TYPES.season]: ChildActions,
} as const satisfies Record<ItemType, ComponentType<DetailsProps>>

// A title's facts over the way into it.
const ItemPage = ({ item }: DetailsProps) => {
  const Actions = ACTIONS[item.type]
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>{item.title}</Text>
      {item.year !== null && <Text style={styles.facts}>{item.year}</Text>}
      {item.summary !== null && <Text style={styles.summary}>{item.summary}</Text>}
      <Actions item={item} />
      <RatingActions item={item} />
    </ScrollView>
  )
}

type ItemScreenProps = { screen: Screen<typeof SCREEN_KINDS.item> }

// A title's page: what it is, and the way into it.
export const ItemScreen = ({ screen }: ItemScreenProps) => {
  const item = useItem(screen.itemId)
  return (
    <QueryBody query={item}>{item.data !== undefined && <ItemPage item={item.data} />}</QueryBody>
  )
}

const styles = StyleSheet.create({
  page: { gap: SPACE.medium, padding: SPACE.edge, alignItems: 'flex-start' },
  title: { color: COLOURS.bark, fontSize: FONT_SIZES.hero },
  facts: { color: COLOURS.barkFaint, fontSize: FONT_SIZES.body },
  summary: { color: COLOURS.bark, fontSize: FONT_SIZES.body, maxWidth: 1100 },
  children: { gap: SPACE.small, alignItems: 'flex-start' },
  rating: { gap: SPACE.small, alignItems: 'flex-start' },
  ratingButtons: { flexDirection: 'row', gap: SPACE.medium, alignItems: 'center' },
})
