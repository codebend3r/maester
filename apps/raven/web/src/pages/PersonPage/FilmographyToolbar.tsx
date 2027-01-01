import {
  type FilmographyTab,
  FILMOGRAPHY_TAB_NAMES,
  tabsShownOf,
} from '@/pages/PersonPage/filmographyTabs'
import { Icon } from '@raven/ui'
import { useId } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SearchField } from '@/components/SearchField/SearchField'
import type { Search } from '@raven/ui/headless'
import { type FilmSort, isFilmSort } from '@/pages/PersonPage/filmSorts'
import { ToolbarPicker } from '@/components/ToolbarPicker/ToolbarPicker'
import { PERSON_COPY } from '@/pages/PersonPage/copy'
import styles from '@/pages/PersonPage/FilmographyToolbar.module.scss'
import { PAGE_PARAMS } from '@/lib/appPaths'

const TAB_LABELS: Record<FilmographyTab, string> = PERSON_COPY.tabs

const count = new Intl.NumberFormat()

type TabSearchProps = { address: URLSearchParams; tab: FilmographyTab }

// The address of tab `tab`, the rest of `address` kept: All's is the page's own, with no `?credits=`.
const tabSearch = ({ address, tab }: TabSearchProps): string => {
  const next = new URLSearchParams(address)
  if (tab === FILMOGRAPHY_TAB_NAMES.all) next.delete(PAGE_PARAMS.credits)
  else next.set(PAGE_PARAMS.credits, tab)
  const query = next.toString()
  return query === '' ? '' : `?${query}`
}

type FilmographyToolbarProps = {
  search: Search
  tab: FilmographyTab
  counts: Record<FilmographyTab, number>
  hasSelfCredits: boolean
  isSelfShown: boolean
  onSelfShownChange: (isShown: boolean) => void
  sort: FilmSort
  onSort: (sort: FilmSort) => void
}

/**
 * The search over titles and roles, the sort, the toggle for appearances as
 * themselves where there are any, and the tabs with something on them, All
 * first; someone with one kind of work gets none. Each tab is named with its count, "Directing, 52", so a
 * screen reader hears the two apart rather than run together. The tabs
 * replace the address rather than stack on it, so Back leaves the page.
 */
export const FilmographyToolbar = ({
  search,
  tab,
  counts,
  hasSelfCredits,
  isSelfShown,
  onSelfShownChange,
  sort,
  onSort,
}: FilmographyToolbarProps) => {
  const id = useId()
  const [address] = useSearchParams()
  const shown = tabsShownOf(counts)
  return (
    <div className={styles.toolbar}>
      <search className={styles.find}>
        <div className={styles.search}>
          <label htmlFor={id} className="visually-hidden">
            {PERSON_COPY.searchTitles}
          </label>
          <span className={styles.searchIcon}>
            <Icon name="search" size={18} />
          </span>
          <SearchField
            id={id}
            search={search}
            className={styles.input}
            placeholder={PERSON_COPY.searchTitles}
          />
        </div>
        <ToolbarPicker
          className={styles.sort}
          label={PERSON_COPY.sort}
          value={sort}
          options={isFilmSort.values}
          labels={PERSON_COPY.sorts}
          isOption={isFilmSort}
          onPick={onSort}
        />
        {hasSelfCredits && (
          <label className={styles.toggle}>
            <input
              type="checkbox"
              checked={isSelfShown}
              onChange={(event) => onSelfShownChange(event.target.checked)}
            />
            {PERSON_COPY.showSelf}
          </label>
        )}
      </search>
      {shown.length > 0 && (
        <nav aria-label={PERSON_COPY.credits}>
          <ul className={styles.tabs}>
            {shown.map((each) => (
              <li key={each}>
                <Link
                  to={{ search: tabSearch({ address, tab: each }) }}
                  replace
                  className={styles.tab}
                  aria-current={each === tab ? 'page' : undefined}
                  aria-label={PERSON_COPY.tabWithCount({
                    label: TAB_LABELS[each],
                    count: count.format(counts[each]),
                  })}
                >
                  {TAB_LABELS[each]}
                  <span className={styles.tabCount}>{count.format(counts[each])}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  )
}
