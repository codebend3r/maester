import type { ReactNode } from 'react'
import { ScrollView, View } from 'react-native'

import { SPACE } from '@/theme/tvTokens'
import { themedStyles } from '@/theme/wrenTheme'

const useStyles = themedStyles(({ colors }) => ({
  split: { backgroundColor: colors.bg, flex: 1, flexDirection: 'row' },
  // A scroller grows to share its row unless told not to, which pushed the list to the TV's right.
  head: { flexGrow: 0 },
  headContent: {
    paddingLeft: SPACE.gutter,
    paddingRight: SPACE.s3,
    paddingVertical: SPACE.gutter,
  },
  list: { flex: 1 },
}))

/**
 * The room a detail page's list keeps inside its scroller. Both columns scroll from the TV's top
 * edge to its bottom and keep the title-safe gutter as padding, since Android cuts a scroller's
 * content at its edge: a control lifted by the remote there would lose its ring and its corners.
 * It grows to the list's height, so a stand-in for no rows sits centred.
 */
export const DETAIL_LIST_CONTENT = {
  flexGrow: 1,
  paddingLeft: SPACE.s3,
  paddingRight: SPACE.gutter,
  paddingVertical: SPACE.gutter,
} as const

type DetailSplitProps = {
  // The head, which keeps its column whole and scrolls on its own when it is taller.
  head: ReactNode
  // The tracks, or an artist's albums, laid out in the rest of the width.
  list: ReactNode
}

// An album's, a playlist's or an artist's page on a TV: the head at the left, the list beside it.
export function DetailSplit({ head, list }: DetailSplitProps) {
  const styles = useStyles()
  return (
    <View style={styles.split}>
      <ScrollView contentContainerStyle={styles.headContent} style={styles.head}>
        {head}
      </ScrollView>
      <View style={styles.list}>{list}</View>
    </View>
  )
}
