import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import type { ComponentType } from 'react'
import { StyleSheet, View } from 'react-native'

import { MarkAndSpinner } from '@/layouts/LoadingMark'
import { TEXT_VARIANTS, Text } from '@/layouts/Text'
import { type PageNotice, loadingLabelOf, noticeWordsOf } from '@/layouts/loadingKit'
import { STUDIO_ROWS, type StudioLayoutProps, type StudioRow } from '@/layouts/studioKit'
import { LINE_RATIO } from '@/layouts/textHeights'
import type { ShelfCard } from '@/queries/cards'
import { pictureStyles } from '@/theme/useTheme'

// How the parts of a studio's page that every screen has are sized on one of them.
export type StudioPartsScale = {
  heading: {
    title: number
    count: number
    gap: number
    inset: number
    top: number
    bottom: number
  }
  notice: {
    words: number
    inset: number
    // The room above and below the words.
    above: number
    markTop: number
    markGap: number
    markWidth: number
  }
}

type StudioHeadingProps = {
  title: string
  count: string
  scale: StudioPartsScale['heading']
}

// The name of a run of a studio's titles, with how many there are at the far edge.
const StudioHeading = ({ title, count, scale }: StudioHeadingProps) => {
  const styles = useStyles()
  return (
    <View
      style={[
        styles.heading,
        {
          gap: scale.gap,
          paddingHorizontal: scale.inset,
          paddingTop: scale.top,
          paddingBottom: scale.bottom,
        },
      ]}
    >
      <Text
        accessibilityRole="header"
        style={[styles.words, { fontSize: scale.title, lineHeight: scale.title * LINE_RATIO }]}
        variant={TEXT_VARIANTS.display}
      >
        {title}
      </Text>
      <Text style={[styles.count, { fontSize: scale.count }]}>{count}</Text>
    </View>
  )
}

// A line of a studio's titles, each `width` wide.
export type StudioCardsProps = {
  cards: readonly ShelfCard[]
  width: number
  onOpen: StudioLayoutProps['onOpen']
}

type StudioRowsForProps = {
  scale: StudioPartsScale['heading']
  // How a kit lays out a line of titles.
  Cards: ComponentType<StudioCardsProps>
}

type StudioRowViewProps = Omit<StudioCardsProps, 'cards'> & { row: StudioRow }

type RowViewProps = {
  [STUDIO_ROWS.heading]: StudioHeadingProps
  [STUDIO_ROWS.cards]: StudioCardsProps
}

/**
 * The rows of a studio's page, the same under the thumb and on a TV: the name of a run of titles,
 * or a line of them, each row drawn by its kind. A kit hands in its sizes and how it lays out a line.
 */
export const studioRowsFor = ({
  scale,
  Cards,
}: StudioRowsForProps): ComponentType<StudioRowViewProps> => {
  const views = {
    [STUDIO_ROWS.heading]: StudioHeading,
    [STUDIO_ROWS.cards]: Cards,
  } as const satisfies ViewsOf<RowViewProps>

  const viewOf = ({ row, ...shown }: StudioRowViewProps): ViewOf<RowViewProps> => {
    switch (row.kind) {
      case STUDIO_ROWS.heading:
        return { key: STUDIO_ROWS.heading, props: { title: row.title, count: row.count, scale } }
      case STUDIO_ROWS.cards:
        return { key: STUDIO_ROWS.cards, props: { cards: row.cards, ...shown } }
      default: {
        const unknown: never = row
        return unknown
      }
    }
  }

  return function StudioRowView(props) {
    return <KeyedView<RowViewProps> view={viewOf(props)} views={views} />
  }
}

type StudioNoticeProps = { notice: PageNotice | null; scale: StudioPartsScale['notice'] }

// In place of a studio's titles: the loading mark, or a line of words.
export const StudioNotice = ({ notice, scale }: StudioNoticeProps) => {
  const styles = useStyles()
  const words = noticeWordsOf(notice)
  const loading = loadingLabelOf(notice)
  return (
    <>
      {words !== null && (
        <Text
          style={[
            styles.words,
            {
              fontSize: scale.words,
              paddingHorizontal: scale.inset,
              paddingVertical: scale.above,
            },
          ]}
        >
          {words}
        </Text>
      )}
      {loading !== null && (
        <MarkAndSpinner
          gap={scale.markGap}
          ground={{ alignItems: 'center', paddingTop: scale.markTop }}
          isOverPicture
          label={loading}
          markWidth={scale.markWidth}
        />
      )}
    </>
  )
}

const useStyles = pictureStyles((colours) =>
  StyleSheet.create({
    heading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
    words: { color: colours.text },
    count: { color: colours.muted },
  }),
)
