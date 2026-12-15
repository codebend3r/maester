import {
  type DownloadGroup,
  type DownloadView,
  type MediaSort,
  SORT_DIRECTIONS,
  sortParts,
  sortTitle,
} from '@raven/core'
import { compareValues, type SortValue } from '@/downloads/DownloadsPage/sortDownloads'
import { isManageSortField, type ManageSortField } from '@/stores/downloadsSort'

// A title's downloads together: a show's episodes, an album's tracks, or a movie on its own.
export type Grouped = { group: DownloadGroup; views: DownloadView[] }

// The downloads by title, in the order main lists them, each title's files in play order.
export const groupsOf = (downloads: readonly DownloadView[]): Grouped[] =>
  [...new Set(downloads.map((view) => view.group.key))].flatMap((key) => {
    const views = downloads
      .filter((view) => view.group.key === key)
      .toSorted((left, right) => left.group.order - right.group.order)
    const first = views[0]
    return first === undefined ? [] : [{ group: first.group, views }]
  })

// What each field Manage sorts on reads off a title: its name, or the size of all its files.
const GROUP_VALUES = {
  title: ({ group }) => sortTitle(group.title),
  size: ({ views }) => views.reduce((sum, view) => sum + view.size, 0),
} as const satisfies Record<ManageSortField, (grouped: Grouped) => SortValue>

type SortGroupsProps = { groups: readonly Grouped[]; sort: MediaSort }

/**
 * The titles in Manage's order, each keeping its files in play order so a season or an album
 * still reads in order: by name, or by the room all its files take. Ties fall back to the name.
 */
export const sortGroups = ({ groups, sort }: SortGroupsProps): Grouped[] => {
  const { field, direction } = sortParts(sort)
  const value = isManageSortField(field) ? GROUP_VALUES[field] : GROUP_VALUES.title
  const sign = direction === SORT_DIRECTIONS.descending ? -1 : 1
  return groups.toSorted(
    (left, right) =>
      compareValues({ left: value(left), right: value(right) }) * sign ||
      sortTitle(left.group.title).localeCompare(sortTitle(right.group.title)),
  )
}
