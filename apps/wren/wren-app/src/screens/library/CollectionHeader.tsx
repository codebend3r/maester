import type { ComponentType, ReactNode } from 'react'
import { type CollectionSearch } from '@raven/wren-native'
import { Text, View } from 'react-native'

import { LIBRARY_PAGE_COPY } from '@raven/wren'
import { type WrenTheme, heldStyles, themedStyles, useFormFactor } from '@/theme/wrenTheme'
import { SIZE, SPACE, TYPE, FORM_FACTORS, type FormFactor, PHONE_HOLDS } from '@/theme/wrenTokens'
import { PageHeader } from '@/ui/PageHeader'
import { SearchField } from '@/ui/SearchField'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  header: { gap: SPACE.s4 },
  countRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACE.s3,
    justifyContent: 'space-between',
    minHeight: SIZE.touchTarget,
  },
  count: { ...TYPE.meta, color: colors.text2, flexGrow: 1, flexShrink: 1 },
  tools: { alignItems: 'center', flexDirection: 'row', gap: SPACE.s3 },
  // The tablet's field keeps to a short measure beside the title.
  tabletSearch: { width: SIZE.emptyMeasure },
}))

// Where a phone sets each part, stacked upright and in one row sideways, so the list starts higher up.
const useHeldStyles = heldStyles({
  [PHONE_HOLDS.upright]: { header: {}, title: {}, search: {} },
  [PHONE_HOLDS.sideways]: {
    header: {
      alignItems: 'flex-end',
      columnGap: SPACE.s4,
      flexDirection: 'row',
      flexWrap: 'wrap',
    },
    title: { flexGrow: 1 },
    search: { width: SIZE.sidewaysSearch },
  },
})

type CollectionHeaderProps = {
  title: string
  // "< Library": the way back on a phone; the tablet's sidebar is its way back.
  onBack: () => void
  // What the way back is called, where it is not Library: a genre's is Genres.
  backTo?: string
  // What sits at the title's end: New playlist.
  actions?: ReactNode
  search?: CollectionSearch
  // How many the list holds, "1,980 albums", or null until it is known.
  count: string | null
  // The list's choice buttons: Sort, and Albums' Cover size after it.
  tools?: ReactNode
  // What sits between the title and the list's tools: Play and Shuffle, the storage card.
  children?: ReactNode
}

type SearchProps = { search: CollectionSearch }

function Search({ search }: SearchProps) {
  return (
    <SearchField
      label={search.placeholder}
      onChangeText={search.onChangeText}
      placeholder={search.placeholder}
      value={search.value}
    />
  )
}

/**
 * A phone's header: back, the title, what sits under it, the search, then the count and tools. It
 * is one tree however the phone is held, so a sheet its tools have open stays up as it turns.
 */
function PhoneHeader({
  title,
  onBack,
  backTo = LIBRARY_PAGE_COPY.title,
  actions,
  search,
  count,
  tools,
  children,
}: CollectionHeaderProps) {
  const styles = useStyles()
  const held = useHeldStyles()
  return (
    <View style={[styles.header, held.header]}>
      <View style={held.title}>
        <PageHeader actions={actions} back={{ label: backTo, onPress: onBack }} title={title} />
      </View>
      {children}
      {search !== undefined && (
        <View style={held.search}>
          <Search search={search} />
        </View>
      )}
      {(count !== null || tools !== undefined) && (
        <View style={styles.countRow}>
          <Text style={styles.count}>{count ?? ''}</Text>
          {tools !== undefined && <View style={styles.tools}>{tools}</View>}
        </View>
      )}
    </View>
  )
}

// A tablet's header: the title with the search and tools at its end, the count under it.
function TabletHeader({ title, actions, search, count, tools, children }: CollectionHeaderProps) {
  const styles = useStyles()
  const end = (
    <View style={styles.tools}>
      {search !== undefined && (
        <View style={styles.tabletSearch}>
          <Search search={search} />
        </View>
      )}
      {tools}
      {actions}
    </View>
  )
  return (
    <View style={styles.header}>
      <PageHeader actions={end} title={title} />
      {count !== null && <Text style={styles.count}>{count}</Text>}
      {children}
    </View>
  )
}

const HEADERS = {
  [FORM_FACTORS.phone]: PhoneHeader,
  [FORM_FACTORS.tablet]: TabletHeader,
} as const satisfies Record<FormFactor, ComponentType<CollectionHeaderProps>>

// A category page's header, laid out for the phone or the tablet.
export function CollectionHeader(props: CollectionHeaderProps) {
  const Header = HEADERS[useFormFactor()]
  return <Header {...props} />
}
