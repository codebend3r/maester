import {
  episodeNumberTag,
  formatDuration,
  type ItemChild,
  type ItemDetails,
  ITEM_TYPES,
  type ItemType,
  type MediaItem,
  primaryVersion,
} from '@raven/core'
import { type ComponentType, createElement, useRef, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'

import { ActionButton } from '@/components/ActionButton'
import { Directors } from '@/components/Directors'
import { QueryBody } from '@/components/QueryBody'
import { RatingSheet } from '@/components/RatingSheet'
import { ScoresPanel } from '@/components/ScoresPanel'
import { StatusPanel } from '@/components/StatusPanel'
import { EpisodeStill, FilmPoster } from '@/components/TitlePicture'
import { VEGA_COPY } from '@/copy'
import { isStatusUnder, scoreCellsOf } from '@/item/scoreCells'
import { timeLeftIn } from '@/item/underWay'
import { useNavigation } from '@/navigation/navigation'
import { type Screen, SCREEN_KINDS } from '@/navigation/screens'
import { useOpeningDirector } from '@/navigation/useOpeningDirector'
import { useVegaWarmUp } from '@/player/warmUp'
import { useItem, useSetItemRating } from '@/queries/queries'
import { COLOURS, FONT_SIZES, SPACE } from '@/theme/tokens'

type DetailsProps = { item: ItemDetails }

// `isOpening`: whether the page opens with the remote on its way in.
type ActionsProps = DetailsProps & { isOpening: boolean }

type PlayRowProps = Pick<ActionsProps, 'isOpening'> & { media: MediaItem }

/**
 * Play, or Resume with the spot the video stopped at and how long is left of it. Resume is said
 * without its spot, which the time left beside it says.
 */
const PlayRow = ({ media, isOpening }: PlayRowProps) => {
  const open = useNavigation((state) => state.open)
  // Play opens at once: the video is readied once the page has stood a moment.
  useVegaWarmUp({ media })
  const isStarted = media.position > 0
  const left = timeLeftIn(media)
  return (
    <View style={styles.play}>
      <ActionButton
        label={isStarted ? VEGA_COPY.resumeAt(formatDuration(media.position)) : VEGA_COPY.play}
        accessibilityLabel={isStarted ? VEGA_COPY.resume : VEGA_COPY.play}
        onPress={() => open({ kind: SCREEN_KINDS.player, media })}
        hasTVPreferredFocus={isOpening}
      />
      {left !== null && <Text style={styles.left}>{left}</Text>}
    </View>
  )
}

// A movie's or an episode's way in, on the version Play starts; nothing for one with no file.
const PlayActions = ({ item, isOpening }: ActionsProps) => {
  const media = primaryVersion(item.versions)
  return media !== undefined && <PlayRow media={media} isOpening={isOpening} />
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
} as const satisfies Record<ItemType, ComponentType<ActionsProps>>

// The picture beside a title: a film's poster or an episode's still, each with its file's marks; none for a show or a season.
const PICTURES = {
  [ITEM_TYPES.movie]: FilmPoster,
  [ITEM_TYPES.episode]: EpisodeStill,
  [ITEM_TYPES.show]: null,
  [ITEM_TYPES.season]: null,
} as const satisfies Record<ItemType, ComponentType<DetailsProps> | null>

type ItemScreenProps = { screen: Screen<typeof SCREEN_KINDS.item> }

type ItemPageProps = DetailsProps &
  ItemScreenProps & {
    // The director the remote opens on, back from their page.
    opening: number | null
  }

/**
 * A title's page: its facts, a movie's directors, its review scores beside the viewer's own marks (under them once
 * four scores fill the row), its summary, and the way into it. It opens with the focus on the
 * way in, the marks one press up; Your rating opens the rating sheet over the page.
 */
const ItemPage = ({ item, screen, opening }: ItemPageProps) => {
  const Actions = ACTIONS[item.type]
  const Picture = PICTURES[item.type]
  const scores = scoreCellsOf(item)
  const save = useSetItemRating(item.id)
  const [isRating, setIsRating] = useState(false)
  const ratingCell = useRef<View>(null)
  const closeSheet = () => {
    setIsRating(false)
    ratingCell.current?.requestTVFocus()
  }
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.page}>
        {Picture !== null && <Picture item={item} />}
        <View style={styles.facts}>
          <Text style={styles.title}>{item.title}</Text>
          {item.year !== null && <Text style={styles.year}>{item.year}</Text>}
          {item.type === ITEM_TYPES.movie && (
            <Directors credits={item.credits} screen={screen} opening={opening} />
          )}
          <View style={isStatusUnder(scores) ? styles.panelsStacked : styles.panels}>
            <ScoresPanel scores={scores} />
            <StatusPanel item={item} onRate={() => setIsRating(true)} ratingCell={ratingCell} />
          </View>
          {item.summary !== null && <Text style={styles.summary}>{item.summary}</Text>}
          <Actions item={item} isOpening={opening === null} />
        </View>
      </ScrollView>
      {isRating && (
        <RatingSheet
          rating={item.userRating}
          onChoose={(rating) => {
            save.mutate(rating)
            closeSheet()
          }}
          onClose={closeSheet}
        />
      )}
    </View>
  )
}

// A title's page: what it is, and the way into it.
export const ItemScreen = ({ screen }: ItemScreenProps) => {
  const item = useItem(screen.itemId)
  const opening = useOpeningDirector(screen)
  return (
    <QueryBody query={item}>
      {item.data !== undefined && <ItemPage item={item.data} screen={screen} opening={opening} />}
    </QueryBody>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexDirection: 'row', gap: SPACE.edge, padding: SPACE.edge, alignItems: 'flex-start' },
  facts: { flexShrink: 1, gap: SPACE.medium, alignItems: 'flex-start' },
  title: { color: COLOURS.bark, fontSize: FONT_SIZES.hero },
  year: { color: COLOURS.lichen, fontSize: FONT_SIZES.body },
  panels: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.medium },
  panelsStacked: { gap: SPACE.medium, alignItems: 'flex-start' },
  summary: { color: COLOURS.bark, fontSize: FONT_SIZES.body, maxWidth: 1100 },
  play: { flexDirection: 'row', alignItems: 'center', gap: SPACE.large },
  left: { color: COLOURS.bark, fontSize: FONT_SIZES.body, fontWeight: 'bold' },
  children: { gap: SPACE.small, alignItems: 'flex-start' },
})
