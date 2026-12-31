import { Icon } from '@raven/native'
import { type ComponentRef, useRef, useState } from 'react'
import { type Pressable, StyleSheet, type TVFocusGuideView, View } from 'react-native'

import { FocusBand } from '@/layouts/FocusBand'
import { GridSizeFold } from '@/layouts/GridSize.focus'
import { HomePlateAlone } from '@/layouts/HomePlate.focus'
import { PageTabs } from '@/layouts/PageTabs.focus'
import { StreamingPlate } from '@/layouts/StreamingPill.focus'
import { TEXT_VARIANTS, Text } from '@/layouts/Text'
import { TvPill } from '@/layouts/TvPill.focus'
import type { GridAction, GridPage, GridProps } from '@/layouts/gridKit'
import { TITLE_ICON } from '@/layouts/gridSizes.focus'
import { requestTVFocus } from '@/layouts/tvFocus'
import { TV_GUTTER, TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themedStyles, useTheme } from '@/theme/useTheme'

const NO_ACTIONS: readonly GridAction[] = []

const NO_PAGES: readonly GridPage[] = []

type GridHeaderProps = Pick<
  GridProps,
  | 'title'
  | 'icon'
  | 'line'
  | 'toolbar'
  | 'ends'
  | 'actions'
  | 'pages'
  | 'finder'
  | 'hasSizes'
  | 'isNarrowed'
> & {
  // What the page says in place of cards, in words.
  notice: string | null
  // Whether the open page has no card for the remote to start on.
  isEmpty: boolean
  // Whether the screen still has its opening focus to give, and how a control here spends it.
  isOpening: boolean
  settle: () => void
}

/**
 * What stands over a TV grid's cards: Home, the page's name and, at the right, a pill for each
 * thing that can be done with what is listed; then the library's pages as tabs, and a page's own
 * search. It hears its controls' focus as it bubbles up, which spends the screen's opening focus.
 */
export const GridHeader = ({
  title,
  icon,
  line,
  toolbar,
  ends = null,
  actions = NO_ACTIONS,
  pages = NO_PAGES,
  finder = null,
  hasSizes = false,
  isNarrowed = false,
  notice,
  isEmpty,
  isOpening,
  settle,
}: GridHeaderProps) => {
  const styles = useStyles()
  const text = useTheme((theme) => theme.palette.text)
  const home = useRef<ComponentRef<typeof Pressable>>(null)
  const [tools, setTools] = useState<ComponentRef<typeof TVFocusGuideView> | null>(null)
  const isCounted = pages.some(({ isOn, count }) => isOn && count !== null)
  return (
    <>
      {/* One band, so Up from the first column's cards meets the tabs before Home; from the tabs it
          lands on the pills, but while the screen opens, when Home takes it and spends nothing. */}
      <FocusBand landing={isOpening ? null : tools}>
        <View style={styles.top}>
          {/* Outside the header, whose controls spend the opening focus: the first card keeps it. */}
          <HomePlateAlone view={home} />
          <View onFocus={settle} style={styles.header}>
            <FocusBand ref={setTools} isFilling>
              <View style={styles.headerRow}>
                {icon !== null && <Icon colour={text} name={icon} size={TITLE_ICON} />}
                <Text
                  accessibilityRole="header"
                  numberOfLines={1}
                  style={styles.title}
                  variant={TEXT_VARIANTS.display}
                >
                  {title}
                </Text>
                <Text numberOfLines={1} style={styles.line}>
                  {isCounted && !isNarrowed ? '' : (line ?? '')}
                </Text>
                {toolbar}
                {hasSizes && <GridSizeFold />}
                {ends}
                {actions.map(({ key, accessibilityLabel, ...action }) => (
                  <TvPill key={key} {...action} spoken={accessibilityLabel} />
                ))}
              </View>
            </FocusBand>
          </View>
          <StreamingPlate onGone={() => requestTVFocus(home.current)} row={styles.streaming} />
        </View>
      </FocusBand>
      {(pages.length > 0 || finder !== null || notice !== null) && (
        <View onFocus={settle} style={styles.under}>
          {pages.length > 0 && <PageTabs isEmpty={isEmpty} pages={pages} />}
          {finder !== null && (
            <FocusBand>
              <View style={styles.finder}>{finder}</View>
            </FocusBand>
          )}
          {notice !== null && <Text style={styles.notice}>{notice}</Text>}
        </View>
      )}
    </>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    top: {
      flexShrink: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: TV_SIZES.space3,
      paddingTop: tvSize(36),
      paddingHorizontal: TV_GUTTER,
    },
    header: { flex: 1 },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: tvSize(14) },
    streaming: { flexShrink: 0 },
    title: { flexShrink: 1, color: colours.text, fontSize: tvSize(50) },
    // Takes the room between the name and the pills, which it keeps at the right with nothing to say.
    line: { flexGrow: 1, flexShrink: 1, color: colours.muted, fontSize: tvSize(24) },
    under: {
      flexShrink: 0,
      gap: TV_SIZES.space2,
      paddingTop: TV_SIZES.space3,
      paddingHorizontal: TV_GUTTER,
    },
    finder: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: TV_SIZES.space3 },
    notice: { color: colours.muted, fontSize: TV_SIZES.textLg },
  }),
)
