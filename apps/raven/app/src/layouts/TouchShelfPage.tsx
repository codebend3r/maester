import type { ComponentProps, ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { TouchLoadingLayer } from '@/layouts/Loading.touch'
import { type PageNotice, loadingLabelOf, noticeWordsOf } from '@/layouts/loadingKit'
import { HomeScrollView } from '@/layouts/ScrollHome.touch'
import { Logo } from '@/layouts/Logo'
import { Text } from '@/layouts/Text'
import { TouchNav } from '@/layouts/TouchNav'
import { SIZES } from '@/theme/appTheme'
import { themedStyles } from '@/theme/useTheme'

type TouchNoticeProps = { children: ReactNode }

// A line of the page in place of what it would show: a failure, a wait, or nothing found.
export const TouchNotice = ({ children }: TouchNoticeProps) => {
  const styles = useStyles()
  return <Text style={styles.notice}>{children}</Text>
}

type TouchShelfPageProps = {
  title: string
  // The way back; left out on Home, which has nothing behind it.
  onBack?: () => void
  isHome?: boolean
  // The search field under the header's buttons.
  search: ReactNode
  // In place of the shelves: the loading mark while they are read, else a line.
  notice: PageNotice | null
  // The page's shelves.
  children: ReactNode
  // Follows the page's scroll, for a page that draws its shelves only as they come near.
  scrollWindow?: Pick<
    ComponentProps<typeof HomeScrollView>,
    'onLayout' | 'onContentSizeChange' | 'onScroll'
  >
}

/**
 * The page every list of shelves wears, once for Home and the search results: the header,
 * its search field and the page's name over the shelves, stacked and scrolled, clear of the
 * side insets of a phone held sideways. A drag puts the keyboard away, and a card under it
 * still takes the first tap.
 */
export const TouchShelfPage = ({
  title,
  onBack,
  isHome = false,
  search,
  notice,
  children,
  scrollWindow,
}: TouchShelfPageProps) => {
  const insets = useSafeAreaInsets()
  const styles = useStyles()
  const words = noticeWordsOf(notice)
  const loading = loadingLabelOf(notice)
  return (
    <View style={styles.ground}>
      <HomeScrollView
        {...scrollWindow}
        contentContainerStyle={[
          styles.shelves,
          {
            paddingTop: insets.top + SIZES.space3,
            paddingBottom: insets.bottom + SIZES.space5,
            // Clear of the Dynamic Island and the corners of a phone held sideways.
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        style={styles.ground}
      >
        <View style={styles.header}>
          <TouchNav isHome={isHome} onBack={onBack} search={search} />
          <View style={styles.brand}>
            <Logo width={SIZES.textXl} />
            <Text accessibilityRole="header" style={styles.pageTitle}>
              {title}
            </Text>
          </View>
        </View>
        {words !== null && <TouchNotice>{words}</TouchNotice>}
        {children}
      </HomeScrollView>
      {loading !== null && <TouchLoadingLayer label={loading} />}
    </View>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    ground: { flex: 1, backgroundColor: colours.ground },
    shelves: { gap: SIZES.space4 },
    header: { gap: SIZES.space3, paddingHorizontal: SIZES.space3 },
    brand: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: SIZES.space2 },
    pageTitle: { flexShrink: 1, color: colours.text, fontSize: SIZES.textXl, fontWeight: 'bold' },
    notice: { color: colours.muted, fontSize: SIZES.text, paddingHorizontal: SIZES.space3 },
  }),
)
