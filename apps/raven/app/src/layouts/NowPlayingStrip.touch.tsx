import { Icon } from '@raven/native'
import { holdActionPropsOf } from '@raven/native/headless'
import { Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Photo } from '@/layouts/Artwork'
import { useTrackCoverMenu } from '@/cardMenu/useTrackCoverMenu'
import { MUSIC_COPY } from '@/layouts/copy'
import { type NowPlayingStripProps, toggleLabelOf } from '@/layouts/musicKit'
import { useMusicStyles } from '@/layouts/MusicParts.touch'
import { TouchQualityLine } from '@/layouts/QualityLine'
import { isTabletClass } from '@/layouts/screenSizes'
import { useScreenClass } from '@/layouts/useScreenClass'
import { Text } from '@/layouts/Text'
import { SIZES } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'
import { themedStyles, useTheme } from '@/theme/useTheme'

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SIZES.space3,
      paddingHorizontal: SIZES.space3,
      paddingTop: SIZES.space2,
      backgroundColor: colours.raised,
    },
    barWords: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SIZES.space2 },
    thumb: {
      width: SIZES.fieldHeight,
      height: SIZES.fieldHeight,
      borderRadius: SIZES.radius,
      backgroundColor: colours.ground,
      overflow: 'hidden',
    },
    thumbPicture: { width: SIZES.fieldHeight, height: SIZES.fieldHeight },
    lines: { flex: 1 },
    barTitle: { color: colours.text, fontSize: SIZES.textSm },
    barLine: { color: colours.muted, fontSize: SIZES.textXs },
    barButton: {
      paddingHorizontal: SIZES.space2,
      paddingVertical: SIZES.space1,
      borderRadius: SIZES.radius,
      backgroundColor: colours.ground,
    },
    barButtonLabel: { color: colours.text, fontSize: SIZES.textSm },
    close: {
      minWidth: SIZES.fieldHeight,
      minHeight: SIZES.fieldHeight,
      alignItems: 'center',
      justifyContent: 'center',
    },
  }),
)

type BarButtonProps = { label: string; onPress: () => void }

// Play or Pause, or Next, beside the strip's words: its word, with room round it for a thumb.
const BarButton = ({ label, onPress }: BarButtonProps) => {
  const music = useMusicStyles()
  const styles = useStyles()
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      hitSlop={SIZES.space2}
      onPress={onPress}
      style={({ pressed }) => [styles.barButton, pressed && music.pressed]}
    >
      <Text style={styles.barButtonLabel}>{label}</Text>
    </Pressable>
  )
}

/**
 * The strip under the screens while a track plays: its cover, title and artists, play or pause,
 * next, and an X at the right that stops the music and closes it; pressed, it opens Now Playing.
 * A tablet's strip has room for the format and quality beside the words; a phone's has none.
 * A long press on its cover opens the playing track's menu.
 */
export const NowPlayingStrip = ({
  track,
  title,
  artists,
  cover,
  quality,
  isPlaying,
  onOpen,
  onToggle,
  onNext,
  onClose,
}: NowPlayingStripProps) => {
  const insets = useSafeAreaInsets()
  const hasRoom = isTabletClass(useScreenClass())
  const muted = useTheme((theme) => theme.palette.muted)
  const music = useMusicStyles()
  const styles = useStyles()
  const coverMenu = useTrackCoverMenu({ track })
  const shownQuality = hasRoom ? quality : null
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, SIZES.space2) }]}>
      <Pressable
        accessibilityLabel={MUSIC_COPY.openNowPlaying}
        accessibilityRole="button"
        accessibilityValue={shownQuality === null ? undefined : { text: shownQuality.label }}
        onPress={onOpen}
        style={({ pressed }) => [styles.barWords, pressed && music.pressed]}
        {...holdActionPropsOf({
          label: MUSIC_COPY.coverHoldAction,
          hint: MUSIC_COPY.coverHoldHint,
          onHold: coverMenu.onLongPress,
        })}
      >
        {/* The cover alone takes the long press; the strip around it speaks for it. */}
        <Pressable
          accessible={false}
          onLongPress={coverMenu.onLongPress}
          onPress={onOpen}
          style={styles.thumb}
        >
          {cover !== null && (
            <Photo drawnWidth={SIZES.fieldHeight} picture={cover} style={styles.thumbPicture} />
          )}
        </Pressable>
        {coverMenu.menu}
        <View style={styles.lines}>
          <Text numberOfLines={1} style={styles.barTitle}>
            {title}
          </Text>
          <Text numberOfLines={1} style={styles.barLine}>
            {artists}
          </Text>
        </View>
        {shownQuality !== null && <TouchQualityLine isInControl quality={shownQuality} />}
      </Pressable>
      <BarButton label={toggleLabelOf(isPlaying)} onPress={onToggle} />
      <BarButton label={MUSIC_COPY.next} onPress={onNext} />
      <Pressable
        accessibilityLabel={MUSIC_COPY.closePlayer}
        accessibilityRole="button"
        hitSlop={SIZES.space1}
        onPress={onClose}
        style={({ pressed }) => [styles.close, pressed && music.pressed]}
      >
        <Icon colour={muted} name={APP_ICONS.close} size={SIZES.textLg} />
      </Pressable>
    </View>
  )
}
