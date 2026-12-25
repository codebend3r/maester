import { LIBRARY_PAGE_COPY } from '@raven/wren'
import type { CollectionSearch } from '@raven/wren-data'
import type { ComponentType, ReactNode, Ref } from 'react'
import { WREN_ROUTES } from '@/routes'
import { useGoBack } from '@/shell/useGoBack'
import { FORM_FACTORS, type FormFactor, useFormFactor } from '@/theme/formFactor'
import { PageHeader } from '@/ui/PageHeader/PageHeader'
import { SearchField } from '@/ui/SearchField/SearchField'
import styles from '@/screens/Collection/CollectionHeader.module.scss'

// The narrow header's way back: what it is called, and where it goes with no page behind it.
export type CollectionBack = { to: string; path: string }

const LIBRARY_BACK = {
  to: LIBRARY_PAGE_COPY.title,
  path: WREN_ROUTES.library,
} as const satisfies CollectionBack

type CollectionHeaderProps = {
  title: string
  // The way back, where it is not Library: a genre's is Genres.
  back?: CollectionBack
  // What sits at the title's end: New playlist.
  actions?: ReactNode
  search?: CollectionSearch
  // How many the list holds, "1,980 albums", or null until it is known.
  count: string | null
  // The list's choices: Sort, and on Albums Cover size.
  tools?: ReactNode
  // What sits between the title and the list's tools: Play and Shuffle.
  children?: ReactNode
  // The header's own element, for a page that measures it: the artists' A to Z rail.
  ref?: Ref<HTMLDivElement>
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
 * The narrow header: "< Library", the title, what sits under it, the search, then the count and
 * sort. The way back is the narrow layout's alone; the sidebar is the wide one's.
 */
function PhoneHeader({
  title,
  back = LIBRARY_BACK,
  actions,
  search,
  count,
  tools,
  children,
  ref,
}: CollectionHeaderProps) {
  // Opened from the sidebar or a link, there may be no page behind it.
  const onBack = useGoBack({ fallback: back.path })
  return (
    <div className={styles.header} ref={ref}>
      <PageHeader actions={actions} back={{ to: back.to, onPress: onBack }} title={title} />
      {children}
      {search !== undefined && <Search search={search} />}
      {(count !== null || tools !== undefined) && (
        <div className={styles.countRow}>
          <p className={styles.count}>{count ?? ''}</p>
          {tools}
        </div>
      )}
    </div>
  )
}

// The wide header: the title with the search and the choices at its end, the count under it.
function TabletHeader({
  title,
  actions,
  search,
  count,
  tools,
  children,
  ref,
}: CollectionHeaderProps) {
  const end = (
    <div className={styles.tools}>
      {search !== undefined && (
        <div className={styles.tabletSearch}>
          <Search search={search} />
        </div>
      )}
      {tools}
      {actions}
    </div>
  )
  return (
    <div className={styles.header} ref={ref}>
      <PageHeader actions={end} title={title} />
      {count !== null && <p className={styles.count}>{count}</p>}
      {children}
    </div>
  )
}

const HEADERS = {
  [FORM_FACTORS.phone]: PhoneHeader,
  [FORM_FACTORS.tablet]: TabletHeader,
} as const satisfies Record<FormFactor, ComponentType<CollectionHeaderProps>>

// A category page's header, laid out for the narrow layout or the wide.
export function CollectionHeader(props: CollectionHeaderProps) {
  const Header = HEADERS[useFormFactor()]
  return <Header {...props} />
}
