import { StyleSheet, View, useWindowDimensions } from 'react-native'

import { type FadeStop, VerticalFade } from '@/layouts/VerticalFade'
import { useTheme } from '@/theme/useTheme'

// One edge's dark: how far in from the edge it reaches, and how it fades from the top down.
type EdgeShade = { height: number; stops: readonly FadeStop[] }

// A chrome's dark behind the title and the corner, and behind the bar.
export type PlayerShades = { top: EdgeShade; foot: EdgeShade }

const SHADE_IDS = { top: 'player-top-shade', foot: 'player-foot-shade' } as const

// What a test finds the shade by.
export const PLAYER_SHADE_TEST_ID = 'player-shade'

// The controls' shade over the video: dark along the top and the foot alone, where their words are, the picture between left clear.
export const PlayerShade = ({ top, foot }: PlayerShades) => {
  const { width } = useWindowDimensions()
  const ground = useTheme((theme) => theme.overPicture.ground)
  return (
    <View pointerEvents="none" style={styles.shade} testID={PLAYER_SHADE_TEST_ID}>
      <VerticalFade colour={ground} id={SHADE_IDS.top} width={width} {...top} />
      <VerticalFade colour={ground} id={SHADE_IDS.foot} width={width} {...foot} />
    </View>
  )
}

const styles = StyleSheet.create({
  shade: { ...StyleSheet.absoluteFill, justifyContent: 'space-between' },
})
