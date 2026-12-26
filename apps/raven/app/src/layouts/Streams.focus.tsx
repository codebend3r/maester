import { STREAMING_COPY } from '@raven/core'
import { type ComponentRef, useEffect, useRef, useState } from 'react'
import { type Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'

import { useScreenFocusScope } from '@/layouts/focus'
import { columnWidthOf, useMeasuredWidth } from '@/layouts/gridScaffold'
import { HomePlateAlone } from '@/layouts/HomePlate.focus'
import { STOP_PLACES, StreamFace } from '@/layouts/StreamFace'
import {
  type ShownStream,
  type StreamsKit,
  type StreamsLayoutProps,
  nextStreamOf,
} from '@/layouts/streamsKit'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { PlateButton } from '@/layouts/tvControls'
import { requestTVFocus } from '@/layouts/tvFocus'
import { TV_GUTTER, TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themedStyles } from '@/theme/useTheme'

const COLUMNS = 2
const CARD_GAP = tvSize(28)

const SCALE = {
  sizes: TV_SIZES,
  picture: { width: tvSize(114), height: tvSize(171) },
} as const

type StopPlateProps = {
  stream: ShownStream
  // Whether it takes the page's opening focus as it is drawn.
  isPreferred: boolean
  // Whether the remote is being sent here, as the stream it was on has ended.
  isNext: boolean
  onFocused: () => void
  onBlurred: () => void
  onPress: () => void
}

const StopPlate = ({
  stream,
  isPreferred,
  isNext,
  onFocused,
  onBlurred,
  onPress,
}: StopPlateProps) => {
  const view = useRef<ComponentRef<typeof Pressable>>(null)
  useEffect(() => {
    if (isNext) requestTVFocus(view.current)
  }, [isNext])
  return (
    <PlateButton
      isPreferred={isPreferred}
      label={stream.stopLabel}
      onBlurred={onBlurred}
      onFocused={onFocused}
      onPress={onPress}
      shouldFocusOnMount={isPreferred}
      text={STREAMING_COPY.stop}
      view={view}
    />
  )
}

/**
 * Streams on a TV: the Home plate, the heading and the streams two to a row, the remote opening
 * on the first one's Stop. As the stream it is on ends, stopped or finished, it moves to the one
 * that takes its place, and to the Home plate once none is left. Nobody streaming, it opens
 * there, and a stream that starts later never takes it, so a press meant for Home stops nobody.
 */
const StreamsLayout = ({
  streams,
  line,
  notice,
  onStop,
  stopping,
  failure,
}: StreamsLayoutProps) => {
  const { isOpening, settle } = useScreenFocusScope()
  const styles = useStyles()
  const window = useWindowDimensions()
  const { width, onLayout } = useMeasuredWidth({ fallback: window.width - TV_GUTTER * 2 })
  const cardWidth = columnWidthOf({ width, columns: COLUMNS, gap: CARD_GAP, shouldRound: true })
  const home = useRef<ComponentRef<typeof Pressable>>(null)
  // The stream whose Stop the remote is on, which a card that goes cannot say of itself.
  const on = useRef<string | null>(null)
  const was = useRef<readonly string[]>([])
  const [next, setNext] = useState<string | null>(null)
  useEffect(() => {
    const now = streams.map(({ id }) => id)
    const lost = on.current
    if (lost !== null && !now.includes(lost)) {
      on.current = null
      const taking = nextStreamOf({ was: was.current, now, lost })
      setNext(taking)
      if (taking === null) requestTVFocus(home.current)
    }
    was.current = now
  }, [streams])
  const isEmpty = streams.length === 0
  useEffect(() => {
    if (!isEmpty || !isOpening) return
    settle()
    requestTVFocus(home.current)
  })
  return (
    <ScrollView contentContainerStyle={styles.page} style={styles.ground}>
      <HomePlateAlone view={home} />
      <View style={styles.heading}>
        <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.title}>
          {STREAMING_COPY.title}
        </Text>
        {line !== null && <Text style={styles.line}>{line}</Text>}
      </View>
      {notice !== null && <Text style={styles.line}>{notice}</Text>}
      <View onLayout={onLayout} style={styles.cards}>
        {streams.map((stream, index) => (
          <StreamFace
            key={stream.id}
            failure={failure}
            scale={SCALE}
            stop={
              <StopPlate
                isNext={next === stream.id}
                isPreferred={isOpening && index === 0}
                onBlurred={() => {
                  if (on.current === stream.id) on.current = null
                }}
                onFocused={() => {
                  on.current = stream.id
                  setNext(null)
                  settle()
                }}
                onPress={() => {
                  // It stays focusable while the server is asked: turning it off would throw the remote off it.
                  if (stopping !== stream.id) onStop(stream.id)
                }}
                stream={stream}
              />
            }
            stopPlace={STOP_PLACES.beside}
            stream={stream}
            width={cardWidth}
          />
        ))}
      </View>
    </ScrollView>
  )
}

// The Streams page on a TV.
export const focusStreams: StreamsKit = { StreamsLayout }

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    ground: { flex: 1, backgroundColor: colours.ground },
    page: { gap: TV_SIZES.space4, paddingVertical: TV_SIZES.space6, paddingHorizontal: TV_GUTTER },
    heading: { gap: TV_SIZES.space0 },
    title: { color: colours.text, fontSize: TV_SIZES.textXl },
    line: { color: colours.muted, fontSize: TV_SIZES.textLg },
    cards: { flexDirection: 'row', flexWrap: 'wrap', gap: CARD_GAP },
  }),
)
