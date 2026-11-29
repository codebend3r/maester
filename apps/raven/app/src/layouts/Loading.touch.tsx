import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { LoadingKit, LoadingLayerProps, LoadingProps } from '@/layouts/loadingKit'
import { LoadingLayer, LoadingMark } from '@/layouts/LoadingMark'
import { TouchNav } from '@/layouts/TouchNav'
import { SIZES } from '@/theme/appTheme'

/** The mark's size under the thumb. */
const MARK = { gap: SIZES.space4, markWidth: SIZES.space6 * 2 } as const

/** The loading screen under the thumb, with the header at the top while a page opens. */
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
})

export const touchLoading: LoadingKit = { Loading }

/** A page's cards on their way under the thumb: the loading screen's mark, dead centre, under the page's header. */
export const TouchLoadingLayer = ({ label }: LoadingLayerProps) => (
  <LoadingLayer {...MARK} label={label} />
)
