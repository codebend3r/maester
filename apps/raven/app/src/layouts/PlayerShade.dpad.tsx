import { StyleSheet, View, useWindowDimensions } from 'react-native'

import { type FadeStop, VerticalFade } from '@/layouts/VerticalFade'
import { tvSize } from '@/theme/tvSizes'
import { useTheme } from '@/theme/useTheme'

// The dark behind the title art and the corner, and behind the bar: the picture between stays clear.
const TOP_SHADE = tvSize(200)
const FOOT_SHADE = tvSize(300)

const TOP_STOPS: readonly FadeStop[] = [
  { offset: 0, opacity: 0.8 },
  { offset: 0.45, opacity: 0.6 },
  { offset: 1, opacity: 0 },
]
const FOOT_STOPS: readonly FadeStop[] = [
  { offset: 0, opacity: 0 },
  { offset: 0.5, opacity: 0.55 },
  { offset: 1, opacity: 0.9 },
]

const SHADE_IDS = { top: 'player-top-shade', foot: 'player-foot-shade' } as const

// The d-pad controls' shade over the video: dark along the top and the foot alone, where their words are.
export const PlayerShade = () => {
  const { width } = useWindowDimensions()
  const ground = useTheme((theme) => theme.overPicture.ground)
  return (
    <View pointerEvents="none" style={styles.shade}>
      <VerticalFade
        colour={ground}
        height={TOP_SHADE}
        id={SHADE_IDS.top}
        stops={TOP_STOPS}
        width={width}
      />
      <VerticalFade
        colour={ground}
        height={FOOT_SHADE}
        id={SHADE_IDS.foot}
        stops={FOOT_STOPS}
        width={width}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  shade: { ...StyleSheet.absoluteFill, justifyContent: 'space-between' },
})
