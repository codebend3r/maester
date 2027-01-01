import {
  FILMOGRAPHY_DEPARTMENTS,
  type FilmographyEntry,
  type Infer,
  oneOf,
  shownFilmography,
} from '@raven/core'

/**
 * The tabs a filmography offers, in order: All, then core's departments in their order but
 * `crew`, whose credits show on All only.
 */
export const FILMOGRAPHY_TAB_NAMES = {
  all: 'all',
  acting: FILMOGRAPHY_DEPARTMENTS.acting,
  directing: FILMOGRAPHY_DEPARTMENTS.directing,
  writing: FILMOGRAPHY_DEPARTMENTS.writing,
  producing: FILMOGRAPHY_DEPARTMENTS.producing,
} as const

const FILMOGRAPHY_TABS = Object.values(FILMOGRAPHY_TAB_NAMES)

export const isFilmographyTab = oneOf(FILMOGRAPHY_TABS)

export type FilmographyTab = Infer<typeof isFilmographyTab>

type EntriesOnProps = {
  entries: readonly FilmographyEntry[]
  tab: FilmographyTab
  isSelfShown: boolean
}

/**
 * The entries a tab lists, in their order, each with only the credits that
 * tab shows; an entry left with none is dropped. Credits as themselves go
 * unless `isSelfShown`.
 */
export const entriesOn = ({ entries, tab, isSelfShown }: EntriesOnProps): FilmographyEntry[] =>
  shownFilmography({
    entries,
    department: tab === FILMOGRAPHY_TAB_NAMES.all ? null : tab,
    isSelfShown,
  })

type TabCountsProps = {
  entries: readonly FilmographyEntry[]
  isSelfShown: boolean
}

// How many entries each tab lists under the same toggle.
export const tabCounts = ({
  entries,
  isSelfShown,
}: TabCountsProps): Record<FilmographyTab, number> => ({
  all: entriesOn({ entries, tab: FILMOGRAPHY_TAB_NAMES.all, isSelfShown }).length,
  acting: entriesOn({ entries, tab: FILMOGRAPHY_TAB_NAMES.acting, isSelfShown }).length,
  directing: entriesOn({ entries, tab: FILMOGRAPHY_TAB_NAMES.directing, isSelfShown }).length,
  writing: entriesOn({ entries, tab: FILMOGRAPHY_TAB_NAMES.writing, isSelfShown }).length,
  producing: entriesOn({ entries, tab: FILMOGRAPHY_TAB_NAMES.producing, isSelfShown }).length,
})

/**
 * The tabs shown: All, then each kind of work with something on it; none for someone whose one
 * kind of work is everything All would list.
 */
export const tabsShownOf = (counts: Record<FilmographyTab, number>): FilmographyTab[] => {
  const { all } = FILMOGRAPHY_TAB_NAMES
  const kinds = FILMOGRAPHY_TABS.filter((tab) => tab !== all && counts[tab] > 0)
  const isOneKind = kinds.length < 2 && kinds.every((tab) => counts[tab] === counts[all])
  return isOneKind ? [] : [all, ...kinds]
}

// The entries whose every credit is as themselves: what the toggle hides.
export const selfCount = (entries: readonly FilmographyEntry[]): number =>
  entries.filter((entry) => entry.credits.every((credit) => credit.isSelf)).length

/**
 * Whether any credit is as themselves, and so whether the page offers the
 * toggle: one beside other work on a title hides too, though its entry stays.
 */
export const hasSelfCredits = (entries: readonly FilmographyEntry[]): boolean =>
  entries.some((entry) => entry.credits.some((credit) => credit.isSelf))
