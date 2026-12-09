import { Pressable, Text, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'

import { PLAYER_COPY, WREN_ICONS } from '@raven/wren'
import { type Cover } from '@raven/wren-native'
import { type WrenTheme, themedStyles, useWrenTheme, shadowOf } from '@/theme/wrenTheme'
import { RADIUS, SHADOWS, SIZE, SPACE, TYPE } from '@/theme/wrenTokens'
import { HeldArt, coverHoldPropsOf } from '@/ui/HeldArt'
import { IconButton } from '@/ui/IconButton'
import { pressedStyleOf } from '@/ui/press'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  card: {
    backgroundColor: colors.raised,
    borderColor: colors.line,
    borderRadius: RADIUS.lg,
    borderWidth: SIZE.hairline,
    height: SIZE.miniPlayer,
    overflow: 'hidden',
    ...shadowOf({ shadow: SHADOWS.card, color: colors.shadow }),
  },
  row: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    paddingLeft: SIZE.floatInset,
    paddingRight: SPACE.s1,
  },
  open: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: SPACE.s3, height: '100%' },
  text: { flex: 1 },
  title: { ...TYPE.rowStrong, color: colors.text },
  line: { ...TYPE.meta, color: colors.text2 },
  error: { ...TYPE.meta, color: colors.accentText },
  track: { bottom: 0, height: SIZE.progressLine, left: 0, position: 'absolute', right: 0 },
  progress: { backgroundColor: colors.accentText, height: '100%' },
}))

// How far up a finger moves the card before letting go opens Now Playing.
const SWIPE_UP = -SIZE.miniPlayer / 2

type MiniPlayerProps = {
  title: string
  artists: string
  cover: Cover | null
  // What went wrong playing, said in the artists' place.
  error: string | null
  isPlaying: boolean
  // How far through the track it is, from 0 to 1.
  progress: number
  onOpen: () => void
  onToggle: () => void
  onNext: () => void
  // Stops the music and empties the queue, which takes the card away.
  onClose: () => void
  // What holding the cover does: the song's cover menu, the screen reader's long press too.
  onArtHold: () => void
}

/**
 * The phone's floating card while a track is queued: its cover, title and artists, pause or
 * play, next and an X that stops the music and closes the card, and a thin red line for how far
 * it has played. A tap or a swipe up opens Now Playing.
 */
export function MiniPlayer({
  title,
  artists,
  cover,
  error,
  isPlaying,
  progress,
  onOpen,
  onToggle,
  onNext,
  onClose,
  onArtHold,
}: MiniPlayerProps) {
  const styles = useStyles()
  const { colors } = useWrenTheme()
  const swipe = usePanGesture({
    activeOffsetY: [-SPACE.s2, SPACE.s2],
    runOnJS: true,
    onDeactivate: ({ translationY }) => {
      if (translationY < SWIPE_UP) onOpen()
    },
  })
  return (
    <GestureDetector gesture={swipe}>
      <View style={styles.card}>
        <View style={styles.row}>
          <Pressable
            {...coverHoldPropsOf(onArtHold)}
            accessibilityLabel={PLAYER_COPY.open({ title, artists })}
            accessibilityRole="button"
            onPress={onOpen}
            style={pressedStyleOf({ style: styles.open })}
          >
            <HeldArt
              cover={cover}
              onHold={onArtHold}
              onPress={onOpen}
              radius={RADIUS.thumb}
              size={SIZE.miniArt}
            />
            <View style={styles.text}>
              <Text numberOfLines={1} style={styles.title}>
                {title}
              </Text>
              <Text numberOfLines={1} style={error === null ? styles.line : styles.error}>
                {error ?? artists}
              </Text>
            </View>
          </Pressable>
          <IconButton
            color={colors.text}
            icon={isPlaying ? WREN_ICONS.pause : WREN_ICONS.play}
            label={isPlaying ? PLAYER_COPY.pause : PLAYER_COPY.play}
            onPress={onToggle}
          />
          <IconButton
            color={colors.text}
            icon={WREN_ICONS.next}
            label={PLAYER_COPY.next}
            onPress={onNext}
          />
          <IconButton icon={WREN_ICONS.close} label={PLAYER_COPY.close} onPress={onClose} />
        </View>
        <View style={styles.track}>
          <View style={[styles.progress, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
      </View>
    </GestureDetector>
  )
}
