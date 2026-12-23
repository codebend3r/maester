import { useRef, useState } from 'react'
import { ScrollView, StyleSheet } from 'react-native'

import { type ListFade, type ListSpan, listFadeOf } from '@/layouts/listFade'
import { PINNED_HEADING, type ShelvesProps } from '@/layouts/shelfKit'
import { MenuRow } from '@/layouts/SideMenuRow.focus'
import { Text } from '@/layouts/Text'
import { TV_SIZES } from '@/theme/tvSizes'
import { themedStyles } from '@/theme/useTheme'

// How far the pinned libraries fade out where the list runs on, on Android TV.
const LIST_FADE = TV_SIZES.space6

const UNREAD_SPAN: ListSpan = { offset: 0, height: 0, content: 0 }
const NO_FADE: ListFade = { start: 0, end: 0 }

// The pinned list's fade, drawn again only as an edge gains or loses the rows past it.
const useListFade = () => {
  const span = useRef(UNREAD_SPAN)
  const [fade, setFade] = useState(NO_FADE)
  const read = (part: Partial<ListSpan>) => {
    span.current = { ...span.current, ...part }
    const next = listFadeOf({ span: span.current, length: LIST_FADE })
    setFade((last) => (last.start === next.start && last.end === next.end ? last : next))
  }
  return { fade, read }
}

type PinnedListProps = Pick<ShelvesProps, 'libraries' | 'onOpenPinned'>

// The pinned libraries under their heading, the one part of the menu that scrolls.
export const PinnedList = ({ libraries, onOpenPinned }: PinnedListProps) => {
  const styles = useStyles()
  const { fade, read } = useListFade()
  return (
    <>
      <Text accessibilityRole="header" style={styles.heading}>
        {PINNED_HEADING}
      </Text>
      <ScrollView
        fadingEdgeLength={fade}
        onContentSizeChange={(_, content) => read({ content })}
        onLayout={({ nativeEvent }) => read({ height: nativeEvent.layout.height })}
        onScroll={({ nativeEvent }) => read({ offset: nativeEvent.contentOffset.y })}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        style={styles.list}
      >
        {libraries.map((library) => (
          <MenuRow
            key={library.key}
            icon={library.icon}
            isLocked={library.isLocked}
            label={library.name}
            note={library.serverName}
            onPress={() => onOpenPinned(library)}
          />
        ))}
      </ScrollView>
    </>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    heading: {
      color: colours.muted,
      fontSize: TV_SIZES.textXs,
      fontWeight: '600',
      paddingHorizontal: TV_SIZES.space2 + TV_SIZES.tvFocusRing,
    },
    list: { flex: 1 },
  }),
)
