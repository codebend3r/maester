import { CoverVisualizer } from '@raven/native'
import { type ComponentRef, useRef } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { useOpeningFocus } from '@/layouts/focus'
import { Cover } from '@/layouts/MusicParts.focus'
import { coverLabelOf, equalizerBandOf, useCoverVisualizer } from '@/layouts/playingCoverKit'
import { useLastFocus } from '@/stores/lastFocus'
import type { Picture } from '@/queries/cards'
import { TV_SIZES } from '@/theme/tvSizes'
import { themedStyles, useTheme } from '@/theme/useTheme'

type PlayingCoverProps = {
  cover: Picture | null
  title: string
  size: number
  isPlaying: boolean
}

/**
 * Now Playing's cover on a TV, with the equalizer always over it: across the cover's lower
 * half, or, for a track with no artwork, the whole square the cover would fill. The remote
 * reaches the cover and a select draws the next of the five equalizers, which the player's
 * preferences keep and Settings picks too. A TV plays music through its video player, which
 * measures no sound, so here the equalizer sways on `@raven/core`'s stand-in while the track plays.
 */
export const PlayingCover = ({ cover, title, size, isPlaying }: PlayingCoverProps) => {
  const view = useRef<ComponentRef<typeof Pressable>>(null)
  const { settle } = useOpeningFocus()
  const note = useLastFocus((state) => state.note)
  const { visualizer, next } = useCoverVisualizer()
  const played = useTheme((theme) => theme.palette.played)
  const styles = useStyles()
  const hasCover = cover !== null
  return (
    <Pressable
      ref={view}
      accessibilityLabel={coverLabelOf({ hasCover, visualizer })}
      accessibilityRole="button"
      onFocus={() => {
        note(view.current)
        settle()
      }}
      onPress={next}
      style={({ focused }) => [styles.plate, focused && styles.focused]}
    >
      <Cover cover={cover} size={size} title={title} />
      <View pointerEvents="none" style={styles.band}>
        <CoverVisualizer
          accent={played}
          height={equalizerBandOf({ size, hasCover })}
          isPlaying={isPlaying}
          visualizer={visualizer}
          width={size}
        />
      </View>
    </Pressable>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    plate: {
      alignSelf: 'flex-start',
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
      overflow: 'hidden',
    },
    focused: { borderColor: colours.text },
    band: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  }),
)
