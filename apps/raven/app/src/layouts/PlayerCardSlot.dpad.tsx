import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'

import { FRAME_EDGES } from '@/layouts/PlayerChromeStyles.dpad'

type PlayerCardSlotProps = {
  // How far the card stands up from the bottom of the screen, clear of the controls while they show.
  lift: number
  children: ReactNode
}

// Where a card stands over the video, at the bottom right, whether or not the controls show.
export const PlayerCardSlot = ({ lift, children }: PlayerCardSlotProps) => (
  <View pointerEvents="box-none" style={[styles.slot, { paddingBottom: FRAME_EDGES.foot + lift }]}>
    {children}
  </View>
)

const styles = StyleSheet.create({
  slot: {
    ...StyleSheet.absoluteFill,
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    paddingHorizontal: FRAME_EDGES.side,
  },
})
