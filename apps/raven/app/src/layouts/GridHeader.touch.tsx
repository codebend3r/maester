import { Icon } from '@raven/native'
import { type ComponentType, type ReactNode, useState } from 'react'
import { StyleSheet, View, useWindowDimensions } from 'react-native'

import { Chip } from '@/layouts/Chip.touch'
import { LIBRARY_CHROME_COPY } from '@/layouts/copy'
import type { GridAction, GridPage, GridProps } from '@/layouts/gridKit'
import { LIBRARY_LAYOUTS, libraryLayoutOf } from '@/layouts/libraryLayout'
import { PagePicker, PagePills } from '@/layouts/LibraryPages.touch'
import { TouchLoadingInline } from '@/layouts/Loading.touch'
import { loadingLabelOf, noticeWordsOf } from '@/layouts/loadingKit'
import { IconPlate } from '@/layouts/MusicParts.touch'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { linesHeightOf } from '@/layouts/textHeights'
import { NavButton, TouchNav } from '@/layouts/TouchNav'
import { SIZES } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'
import { themedStyles, useTheme } from '@/theme/useTheme'

// How wide the library's icon stands beside its name.
const TITLE_ICON = SIZES.textXl * 1.25

// The widest the search box grows in the toolbar's row, so the tools beside it keep theirs.
const SEARCH_WIDTHS = { least: 200, most: 360 } as const

// What a touch grid's header draws, whichever way the window's width lays it out.
type GridHeaderProps = Pick<
  GridProps,
  'title' | 'icon' | 'line' | 'notice' | 'search' | 'toolbar' | 'ends' | 'isSearched' | 'onBack'
> & {
  pages: readonly GridPage[]
  actions: readonly GridAction[]
  // How wide the header stands, which the pills are fitted to.
  room: number
}

type ActionsProps = { actions: readonly GridAction[] }

// The buttons that play from the library as chips with their words, where the row has the room.
const WordedActions = ({ actions }: ActionsProps) =>
  actions.map((action) => (
    <Chip
      key={action.key}
      icon={action.icon}
      label={action.accessibilityLabel}
      onPress={action.onPress}
      text={action.label}
    />
  ))

// The buttons that play from the library as round icons, on a phone.
const RoundActions = ({ actions }: ActionsProps) =>
  actions.map((action) => (
    <IconPlate
      key={action.key}
      icon={action.icon}
      isOn={false}
      label={action.accessibilityLabel}
      onPress={action.onPress}
    />
  ))

type TitleBlockProps = Pick<GridHeaderProps, 'title' | 'icon' | 'line'> & {
  // The buttons that play from the library, at the right of its name.
  children: ReactNode
}

/**
 * The library's name with what it holds under it, and the buttons that play from it at the
 * right. The line keeps its height while it has no words, so nothing under it moves as a page
 * switches.
 */
const TitleBlock = ({ title, icon, line, children }: TitleBlockProps) => {
  const styles = useStyles()
  const text = useTheme((theme) => theme.palette.text)
  const { fontScale } = useWindowDimensions()
  return (
    <View style={styles.titleRow}>
      <View style={styles.names}>
        <View style={styles.name}>
          {icon !== null && <Icon colour={text} name={icon} size={TITLE_ICON} />}
          <Text
            variant={TEXT_VARIANTS.display}
            accessibilityRole="header"
            numberOfLines={2}
            style={styles.title}
          >
            {title}
          </Text>
        </View>
        <Text
          numberOfLines={1}
          style={[styles.line, { minHeight: linesHeightOf({ sizes: [SIZES.textSm], fontScale }) }]}
        >
          {line ?? ''}
        </Text>
      </View>
      <View style={styles.actions}>{children}</View>
    </View>
  )
}

type HeaderNoticeProps = Pick<GridHeaderProps, 'notice'>

// In place of the cards, under every control: the loading mark, or a line of words.
const HeaderNotice = ({ notice }: HeaderNoticeProps) => {
  const styles = useStyles()
  const words = noticeWordsOf(notice)
  const loading = loadingLabelOf(notice)
  return (
    <>
      {words !== null && <Text style={styles.notice}>{words}</Text>}
      {loading !== null && <TouchLoadingInline label={loading} />}
    </>
  )
}

type ToolRowProps = Pick<GridHeaderProps, 'search' | 'toolbar' | 'ends'>

/**
 * The toolbar where there is room for it in one row: the search box, the sort and its order,
 * then at the far end the view and Lock. It wraps before it would ever scroll.
 */
const ToolRow = ({ search, toolbar, ends }: ToolRowProps) => {
  const styles = useStyles()
  return (
    <View style={styles.toolRow}>
      {!!search && <View style={styles.searchSlot}>{search}</View>}
      {toolbar}
      <View style={styles.spacer} />
      {ends}
    </View>
  )
}

/**
 * The header of a grid that draws no pages, every page's but a library's: the way back with
 * the search box, the name, the toolbar, then the line, whose length changes, under them.
 */
const PlainHeader = ({ title, icon, line, notice, search, toolbar, onBack }: GridHeaderProps) => {
  const styles = useStyles()
  const text = useTheme((theme) => theme.palette.text)
  return (
    <>
      <TouchNav onBack={onBack} search={search} />
      <View style={styles.plainTitleRow}>
        {icon !== null && <Icon colour={text} name={icon} size={TITLE_ICON} />}
        <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.plainTitle}>
          {title}
        </Text>
      </View>
      {/* The buttons stay put as a page switches: the line, whose length changes with the page, sits under them. */}
      <View style={styles.plainToolbar}>{toolbar}</View>
      {line !== null && <Text style={styles.line}>{line}</Text>}
      <HeaderNotice notice={notice} />
    </>
  )
}

/**
 * A wide window's header, beside the rail that holds the pages and under the bar that holds
 * the way back: the name with Shuffle at its right, then the toolbar's one row.
 */
const RailHeader = ({
  title,
  icon,
  line,
  actions,
  search,
  toolbar,
  ends,
  notice,
}: GridHeaderProps) => (
  <>
    <TitleBlock icon={icon} line={line} title={title}>
      <WordedActions actions={actions} />
    </TitleBlock>
    <ToolRow ends={ends} search={search} toolbar={toolbar} />
    <HeaderNotice notice={notice} />
  </>
)

// A medium window's header: the way back, the name with Shuffle at its right, the pages as pills, then the toolbar's row.
const PillsHeader = ({
  title,
  icon,
  line,
  pages,
  actions,
  search,
  toolbar,
  ends,
  notice,
  room,
  onBack,
}: GridHeaderProps) => (
  <>
    <TouchNav onBack={onBack} />
    <TitleBlock icon={icon} line={line} title={title}>
      <WordedActions actions={actions} />
    </TitleBlock>
    <PagePills pages={pages} room={room} />
    <ToolRow ends={ends} search={search} toolbar={toolbar} />
    <HeaderNotice notice={notice} />
  </>
)

/**
 * A phone's header: the way back with the search button at the right, which shows and hides
 * the library's search box under it; the name with Shuffle as a round button; then one row,
 * the pages' picker filling it beside the folded sort, the folded view and Lock.
 */
const PickerHeader = ({
  title,
  icon,
  line,
  pages,
  actions,
  search,
  toolbar,
  ends,
  notice,
  isSearched = false,
  onBack,
}: GridHeaderProps) => {
  const styles = useStyles()
  const [isOpen, setOpen] = useState(false)
  // A box that holds text is never hidden, or the cards would be searched by words out of sight.
  const isShown = isOpen || isSearched
  return (
    <>
      <TouchNav
        onBack={onBack}
        search={!!search && isShown ? search : undefined}
        tools={
          !!search && (
            <NavButton
              icon={APP_ICONS.search}
              isExpanded={isShown}
              isRaised={false}
              label={isShown ? LIBRARY_CHROME_COPY.hideSearch : LIBRARY_CHROME_COPY.showSearch}
              onPress={() => setOpen(!isShown)}
            />
          )
        }
      />
      <TitleBlock icon={icon} line={line} title={title}>
        <RoundActions actions={actions} />
      </TitleBlock>
      <View style={styles.pickerRow}>
        <PagePicker pages={pages} />
        {toolbar}
        {ends}
      </View>
      <HeaderNotice notice={notice} />
    </>
  )
}

// The headers a touch grid draws: the plain one of a grid handed no pages, and a library's at each width.
const GRID_HEADER_KINDS = { plain: 'plain', ...LIBRARY_LAYOUTS } as const

type GridHeaderKind = (typeof GRID_HEADER_KINDS)[keyof typeof GRID_HEADER_KINDS]

export const GRID_HEADERS = {
  [GRID_HEADER_KINDS.plain]: PlainHeader,
  [GRID_HEADER_KINDS.rail]: RailHeader,
  [GRID_HEADER_KINDS.pills]: PillsHeader,
  [GRID_HEADER_KINDS.picker]: PickerHeader,
} as const satisfies Record<GridHeaderKind, ComponentType<GridHeaderProps>>

type GridHeaderKindOfProps = {
  pages: readonly GridPage[]
  // How wide the window is.
  width: number
}

// The header a grid draws: the plain one with no pages, else the one the window's width lays a library out in.
export const gridHeaderKindOf = ({ pages, width }: GridHeaderKindOfProps): GridHeaderKind =>
  pages.length === 0 ? GRID_HEADER_KINDS.plain : libraryLayoutOf(width)

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    // As tall as a round action whether or not the page has one, so the controls under it never move.
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SIZES.space3,
      minHeight: SIZES.controlLarge,
    },
    names: { flex: 1, gap: SIZES.space1 },
    name: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space2 },
    title: { flexShrink: 1, color: colours.text, fontSize: SIZES.textXl, fontWeight: 'bold' },
    line: { color: colours.muted, fontSize: SIZES.textSm },
    actions: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space2 },
    plainTitleRow: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space2 },
    plainTitle: { flex: 1, color: colours.text, fontSize: SIZES.textXl, fontWeight: 'bold' },
    plainToolbar: { flexDirection: 'row', flexWrap: 'wrap', gap: SIZES.space1 },
    toolRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SIZES.space1 },
    searchSlot: {
      flexGrow: 1,
      flexBasis: SEARCH_WIDTHS.least,
      maxWidth: SEARCH_WIDTHS.most,
    },
    spacer: { flex: 1 },
    pickerRow: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space1 },
    notice: { color: colours.muted, fontSize: SIZES.text },
  }),
)
