import { visualizerBandHeightOf } from '@raven/core'
import { CoverVisualizer } from '@raven/native'
import { isPlayingOf, useAudioQueue, usePlayerPrefs } from '@raven/ui/headless'
import { COVER_MENU_COPY } from '@raven/wren'
import { useState } from 'react'
import { Pressable, View } from 'react-native'

import type { Playing } from '@/screens/nowPlaying/usePlaying'
import { themedStyles, useWrenTheme } from '@/theme/wrenTheme'
import { RADIUS } from '@/theme/wrenTokens'
import { AlbumArt } from '@/ui/AlbumArt'
import { TrackCoverMenu } from '@/ui/CoverMenu'
import { coverHoldPropsOf } from '@/ui/HeldArt'
import { pressedStyleOf } from '@/ui/press'

const useStyles = themedStyles(() => ({
  cover: { alignSelf: 'center' },
  // Laid over the art rather than clipping its wrapper, which would cut the raised shadow off.
  band: {
    borderBottomLeftRadius: RADIUS.art,
    borderBottomRightRadius: RADIUS.art,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
    position: 'absolute',
    right: 0,
  },
}))

type PlayerCoverProps = Pick<Playing, 'cover' | 'track'> & {
  // The cover's side, which the layout fits to its column.
  size: number
}

/**
 * The playing song's cover, large and raised, in the middle of its column. Held, or through the
 * screen reader's long press, it opens the song's cover menu: what it is, Go to album and Go to
 * artist. Over its lower half the equalizer follows the sound, drawn the way Settings picks, and
 * moves only while the queue plays.
 */
export function PlayerCover({ cover, track, size }: PlayerCoverProps) {
  const styles = useStyles()
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const openMenu = () => setIsMenuOpen(true)
  const { colors } = useWrenTheme()
  const visualizer = usePlayerPrefs((prefs) => prefs.visualizer)
  const isPlaying = useAudioQueue(isPlayingOf)
  const bandHeight = visualizerBandHeightOf(size)
  return (
    <Pressable
      {...coverHoldPropsOf(openMenu)}
      accessibilityLabel={COVER_MENU_COPY.cover(track.title)}
      accessibilityRole="image"
      onLongPress={openMenu}
      style={pressedStyleOf({ style: styles.cover })}
    >
      <AlbumArt cover={cover} isRaised radius={RADIUS.art} size={size} />
      <View pointerEvents="none" style={[styles.band, { height: bandHeight }]}>
        <CoverVisualizer
          accent={colors.accent}
          height={bandHeight}
          isPlaying={isPlaying}
          visualizer={visualizer}
          width={size}
        />
      </View>
      {isMenuOpen && <TrackCoverMenu onClose={() => setIsMenuOpen(false)} track={track} />}
    </Pressable>
  )
}
