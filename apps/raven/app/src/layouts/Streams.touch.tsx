import { STREAMING_COPY } from '@raven/core'
import { Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { columnWidthOf, useMeasuredWidth } from '@/layouts/gridScaffold'
import { isTabletClass } from '@/layouts/screenSizes'
import { HomeScrollView } from '@/layouts/ScrollHome.touch'
import { STOP_PLACES, StreamFace } from '@/layouts/StreamFace'
import type { ShownStream, StreamsKit, StreamsLayoutProps } from '@/layouts/streamsKit'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { TouchNav } from '@/layouts/TouchNav'
import { useScreenClass } from '@/layouts/useScreenClass'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { themedStyles } from '@/theme/useTheme'

// How a card lies on a phone, one to a row, and on a tablet, two.
const PHONE = {
  columns: 1,
  stopPlace: STOP_PLACES.foot,
  scale: { sizes: SIZES, picture: { width: 60, height: 90 } },
} as const
const TABLET = {
  columns: 2,
  stopPlace: STOP_PLACES.beside,
  scale: { sizes: SIZES, picture: { width: 76, height: 114 } },
} as const

type StopButtonProps = {
  stream: ShownStream
  isStopping: boolean
  onStop: (id: string) => void
}

const StopButton = ({ stream, isStopping, onStop }: StopButtonProps) => {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityLabel={stream.stopLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled: isStopping }}
      disabled={isStopping}
      onPress={() => onStop(stream.id)}
      style={({ pressed }) => [
        styles.stop,
        pressed && { opacity: OPACITIES.pressed },
        isStopping && { opacity: OPACITIES.disabled },
      ]}
    >
      <Text style={styles.stopWords}>{STREAMING_COPY.stop}</Text>
    </Pressable>
  )
}

/**
 * Streams under the thumb: the header every page has, without the pill its heading already
 * spells out, and the streams as cards, one to a row on a phone and two on a tablet.
 */
const StreamsLayout = ({
  streams,
  line,
  notice,
  onStop,
  stopping,
  failure,
  onBack,
}: StreamsLayoutProps) => {
  const insets = useSafeAreaInsets()
  const styles = useStyles()
  const { columns, stopPlace, scale } = isTabletClass(useScreenClass()) ? TABLET : PHONE
  const { width, onLayout } = useMeasuredWidth({ fallback: 0 })
  const cardWidth = columnWidthOf({ width, columns, gap: SIZES.space3, shouldRound: true })
  return (
    <HomeScrollView
      contentContainerStyle={[
        styles.page,
        {
          paddingTop: insets.top + SIZES.space2,
          paddingBottom: insets.bottom + SIZES.space5,
          paddingLeft: insets.left + SIZES.space3,
          paddingRight: insets.right + SIZES.space3,
        },
      ]}
      style={styles.ground}
    >
      <TouchNav hasStreaming={false} onBack={onBack} />
      <View style={styles.heading}>
        <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.title}>
          {STREAMING_COPY.title}
        </Text>
        {line !== null && <Text style={styles.line}>{line}</Text>}
      </View>
      {notice !== null && <Text style={styles.line}>{notice}</Text>}
      <View onLayout={onLayout} style={styles.cards}>
        {width > 0 &&
          streams.map((stream) => (
            <StreamFace
              key={stream.id}
              failure={failure}
              scale={scale}
              stop={
                <StopButton isStopping={stopping === stream.id} onStop={onStop} stream={stream} />
              }
              stopPlace={stopPlace}
              stream={stream}
              width={cardWidth}
            />
          ))}
      </View>
    </HomeScrollView>
  )
}

// The Streams page on phones and tablets.
export const touchStreams: StreamsKit = { StreamsLayout }

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    ground: { flex: 1, backgroundColor: colours.ground },
    page: { gap: SIZES.space3 },
    heading: { gap: SIZES.space0 },
    title: { color: colours.text, fontSize: SIZES.textXl },
    line: { color: colours.muted, fontSize: SIZES.text },
    cards: { flexDirection: 'row', flexWrap: 'wrap', gap: SIZES.space3 },
    stop: {
      minWidth: SIZES.fieldHeight,
      minHeight: SIZES.fieldHeight,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: SIZES.space3,
      borderRadius: SIZES.radius,
      backgroundColor: colours.quiet,
    },
    stopWords: { color: colours.text, fontSize: SIZES.textSm, fontWeight: '600' },
  }),
)
