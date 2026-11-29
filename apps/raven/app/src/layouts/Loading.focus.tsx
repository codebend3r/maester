import { StyleSheet, View } from 'react-native'

import { HomePlate } from '@/layouts/HomePlate.focus'
import type { LoadingKit, LoadingLayerProps, LoadingProps } from '@/layouts/loadingKit'
import { LoadingLayer, LoadingMark } from '@/layouts/LoadingMark'
import { TV_GUTTER, TV_SIZES } from '@/theme/tvSizes'

/** The mark's size on a TV, read from across the room. */
const MARK = { gap: TV_SIZES.space5, markWidth: TV_SIZES.space8 * 2 } as const

/**
 * A TV's loading screen, read from across the room; Back is the remote's own key, and the way
 * Home sits over the mark's top left on every screen but Home, leaving the mark centred.
 */
const Loading = ({ label, isHome = false }: LoadingProps) => (
  <View style={styles.screen}>
    <LoadingMark {...MARK} label={label} />
    {!isHome && (
      <View style={styles.nav}>
        <HomePlate />
      </View>
    )}
  </View>
)

const styles = StyleSheet.create({
  screen: { flex: 1 },
  nav: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: TV_SIZES.space6,
    paddingHorizontal: TV_GUTTER,
  },
})

export const focusLoading: LoadingKit = { Loading }

/** A TV page's cards on their way: the loading screen's mark, dead centre, over the page's header. */
export const FocusLoadingLayer = ({ label }: LoadingLayerProps) => (
  <LoadingLayer {...MARK} label={label} />
)
