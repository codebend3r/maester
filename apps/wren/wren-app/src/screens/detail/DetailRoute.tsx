import { type DetailStandInProps, type DetailViews, detailRouteWith } from '@raven/wren-native'
import type { ReactNode } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'

import { LoadingMark } from '@/components/LoadingMark'
import { Notice } from '@/components/Notice'
import { BackButton } from '@/screens/detail/BackButton'
import { usePageInsets } from '@/shell/useShell'
import { type WrenTheme, themedStyles } from '@/theme/wrenTheme'
import { SPACE } from '@/theme/wrenTokens'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  ground: { backgroundColor: colors.bg, flex: 1 },
  content: { gap: SPACE.s4 },
  centre: { alignItems: 'center', justifyContent: 'center' },
}))

type DetailFrameProps = { children: ReactNode }

/** A page that has nothing to show yet, or will not: what stands in for it, and the way back. */
function DetailFrame({ children }: DetailFrameProps) {
  const styles = useStyles()
  const insets = usePageInsets()
  return (
    <ScrollView contentContainerStyle={[styles.content, insets]} style={styles.ground}>
      <View>
        <BackButton />
      </View>
      {children}
    </ScrollView>
  )
}

/*
 * The page while it is read: the loading mark dead centre of the screen, its words said aloud,
 * under the way back.
 */
function DetailLoading({ text }: DetailStandInProps) {
  const styles = useStyles()
  const insets = usePageInsets()
  return (
    <View style={styles.ground}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.centre]}>
        <LoadingMark label={text} />
      </View>
      <View style={[styles.content, insets]}>
        <View>
          <BackButton />
        </View>
      </View>
    </View>
  )
}

/** The page missing from the server or not read: its words. */
function DetailNotice({ text }: DetailStandInProps) {
  return (
    <DetailFrame>
      <Notice text={text} />
    </DetailFrame>
  )
}

const PHONE_DETAIL_VIEWS = {
  loading: DetailLoading,
  notice: DetailNotice,
} as const satisfies DetailViews

/** A page reading one thing from its address, in the phone's stand-ins, each with the way back. */
export const DetailRoute = detailRouteWith({ views: PHONE_DETAIL_VIEWS })
