import { type FilmographyEntry, isOnlySelf, rolesOf } from '@raven/core'
import {
  entriesOn,
  hasSelfCredits,
  isFilmographyTab,
  tabCounts,
  FILMOGRAPHY_TAB_NAMES,
} from '@/pages/PersonPage/filmographyTabs'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Loading } from '@/components/Skeleton/Skeleton'
import { useAddressSearch } from '@/lib/useSearch'
import { FilmographyBones, FilmographyGrid } from '@/pages/PersonPage/FilmographyGrid'
import { FILM_SORTS, type FilmSort, sortedFilms } from '@/pages/PersonPage/filmSorts'
import { FilmographyToolbar } from '@/pages/PersonPage/FilmographyToolbar'
import { COMMON_COPY } from '@/lib/copy'
import { PERSON_COPY } from '@/pages/PersonPage/copy'
import styles from '@/pages/PersonPage/PersonPage.module.scss'
import { PAGE_PARAMS } from '@/lib/appPaths'

// Text as a search compares it: no case, and no accents, so "amelie" finds Amélie.
const fold = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase()

type MatchesProps = { entry: FilmographyEntry; query: string }

// Whether a title, or a part they play in it the tab shows, holds `query`, already folded.
const matches = ({ entry, query }: MatchesProps): boolean =>
  query === '' ||
  fold(`${entry.title}\n${rolesOf(entry).join(COMMON_COPY.separator)}`).includes(query)

type EmptyMessageProps = {
  rows: number
  query: string
  name: string
}

// What shows in place of the films when there are none, or null while there are some.
const emptyMessage = ({ rows, query, name }: EmptyMessageProps): string | null => {
  if (rows > 0) return null
  if (query) return PERSON_COPY.noMatch(query)
  return PERSON_COPY.noTitles(name)
}

type FilmographySkeletonProps = { name: string }

// A person's whole filmography on its way: posters' stand-ins, which a screen reader hears as `name`'s.
export const FilmographySkeleton = ({ name }: FilmographySkeletonProps) => (
  <Loading label={PERSON_COPY.fetchingFilmography(name)}>
    <FilmographyBones />
  </Loading>
)

type FilmographyProps = {
  name: string
  entries: readonly FilmographyEntry[]
}

/**
 * A person's films as posters under a tab for each kind of work, with a search, a sort and the
 * toggle for appearances as themselves. The tab rides in the address as `?credits=`, which a link
 * from a title sets to the work they did on it, and one with nothing on it is All.
 */
export const Filmography = ({ name, entries }: FilmographyProps) => {
  const search = useAddressSearch()
  const [address] = useSearchParams()
  const [isSelfAsked, setIsSelfAsked] = useState(false)
  const [sort, setSort] = useState<FilmSort>(FILM_SORTS.newest)
  const hasOnlySelf = useMemo(() => isOnlySelf(entries), [entries])
  const isSelfShown = isSelfAsked || hasOnlySelf
  const counts = useMemo(() => tabCounts({ entries, isSelfShown }), [entries, isSelfShown])
  const asked = address.get(PAGE_PARAMS.credits)
  const tab = isFilmographyTab(asked) && counts[asked] > 0 ? asked : FILMOGRAPHY_TAB_NAMES.all
  /**
   * Each keystroke draws the page again, but the films, and so their grid,
   * change only once the query the search settles on does.
   */
  const query = search.query
  const rows = useMemo(() => {
    const folded = fold(query)
    const found = entriesOn({ entries, tab, isSelfShown }).filter((entry) =>
      matches({ entry, query: folded }),
    )
    return sortedFilms({ entries: found, sort })
  }, [entries, tab, isSelfShown, query, sort])
  const message = emptyMessage({ rows: rows.length, query, name })
  return (
    <>
      <FilmographyToolbar
        search={search}
        tab={tab}
        counts={counts}
        hasSelfCredits={hasSelfCredits(entries) && !hasOnlySelf}
        isSelfShown={isSelfShown}
        onSelfShownChange={setIsSelfAsked}
        sort={sort}
        onSort={setSort}
      />
      {message == null && <FilmographyGrid entries={rows} />}
      {message != null && <p className={styles.message}>{message}</p>}
    </>
  )
}
