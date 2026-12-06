import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { LoadingKit, LoadingLayerProps, LoadingProps } from '@/layouts/loadingKit'
import { LoadingLayer, LoadingMark, MarkAndSpinner } from '@/layouts/LoadingMark'
import { TouchNav } from '@/layouts/TouchNav'
import { SIZES } from '@/theme/appTheme'

// The mark's size under the thumb.
const MARK = { gap: SIZES.space4, markWidth: SIZES.space6 * 2 } as const

// The loading screen under the thumb, with the header at the top while a page opens.
const Loading = ({ label, onBack, isHome = false }: LoadingProps) => {
  const insets = useSafeAreaInsets()
  return (
    <View style={styles.screen}>
      <LoadingMark {...MARK} label={label} />
      <View
        style={[
          styles.nav,
          {
            paddingTop: insets.top,
            paddingLeft: insets.left + SIZES.space3,
            paddingRight: insets.right + SIZES.space3,
          },
        ]}
      >
        <TouchNav isHome={isHome} onBack={onBack} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  nav: { position: 'absolute', top: 0, left: 0, right: 0 },
  // In the page's own flow, below the last of a header whose height the page sets, never over it.
  inline: { alignItems: 'center', paddingTop: SIZES.space8 },
})

export const touchLoading: LoadingKit = { Loading }

// A page's cards on their way under the thumb: the loading screen's mark, dead centre, under the page's header.
export const TouchLoadingLayer = ({ label }: LoadingLayerProps) => (
  <LoadingLayer {...MARK} label={label} />
)

// The mark where a grid's cards will be: half the loading screen's, as a grid's header can be tall.
const INLINE_MARK = { gap: SIZES.space3, markWidth: SIZES.space6 } as const

/**
 * A grid's cards on their way under the thumb: a small mark in the page's own flow, below its
 * header however tall the header grows, clear of the header's words and buttons.
 */
export const TouchLoadingInline = ({ label }: LoadingLayerProps) => (
  <MarkAndSpinner {...INLINE_MARK} ground={styles.inline} label={label} />
)
