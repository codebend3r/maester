import {
  STUDIOS_COPY,
  STUDIO_SORT_FIELDS,
  type StudioSort,
  type StudioSortField,
  isStudioSortField,
  reversedDirection,
  startingStudioSort,
} from '@raven/core'
import type { Search } from '@raven/ui/headless'
import { DirectionButton } from '@/components/DirectionButton/DirectionButton'
import { ToolbarMenu, type ToolbarMenuGroup } from '@/components/ToolbarMenu/ToolbarMenu'
import { TOOLBAR_MENU_COPY } from '@/components/ToolbarMenu/copy'
import { orderGroup } from '@/components/ToolbarMenu/orderGroup'
import { ToolbarPicker } from '@/components/ToolbarPicker/ToolbarPicker'
import { ToolbarSearch } from '@/components/ToolbarSearch/ToolbarSearch'
import { COMMON_COPY } from '@/lib/copy'
import { useStudioSort } from '@/stores/studioSort'
import styles from '@/components/StudioWall/StudioToolbar.module.scss'

type SortGroupsProps = {
  sort: StudioSort
  onSort: (field: StudioSortField) => void
  onReverse: () => void
}

// A phone's Sort menu: what the studios are in order by, and which way.
const sortGroups = ({ sort, onSort, onReverse }: SortGroupsProps): ToolbarMenuGroup[] => [
  {
    label: COMMON_COPY.sort,
    choices: Object.values(STUDIO_SORT_FIELDS).map((field) => ({
      key: field,
      label: STUDIOS_COPY.sortFields[field],
      isChosen: field === sort.field,
      onPick: () => onSort(field),
    })),
  },
  orderGroup({
    direction: sort.direction,
    labels: STUDIOS_COPY.directions[sort.field],
    onReverse,
  }),
]

type StudioToolbarProps = { search: Search }

/**
 * The studios' tools: the search over their names, what they are in order by and which way. On a
 * phone the order is a menu behind one square, as a library's is.
 */
export const StudioToolbar = ({ search }: StudioToolbarProps) => {
  const sort = useStudioSort((state) => state.sort)
  const setSort = useStudioSort((state) => state.setSort)
  const sortBy = (field: StudioSortField) => setSort(startingStudioSort(field))
  const reverse = () => setSort({ ...sort, direction: reversedDirection(sort.direction) })
  return (
    <search className={styles.toolbar}>
      <ToolbarSearch
        search={search}
        label={STUDIOS_COPY.search}
        placeholder={STUDIOS_COPY.search}
        className={styles.search}
      />
      <ToolbarPicker
        className={styles.sort}
        label={COMMON_COPY.sort}
        value={sort.field}
        options={Object.values(STUDIO_SORT_FIELDS)}
        labels={STUDIOS_COPY.sortFields}
        isOption={isStudioSortField}
        onPick={sortBy}
      />
      <DirectionButton
        className={styles.direction}
        direction={sort.direction}
        labels={STUDIOS_COPY.directions[sort.field]}
        onReverse={reverse}
      />
      <ToolbarMenu
        className={styles.menu}
        icon={sort.direction}
        label={TOOLBAR_MENU_COPY.sort}
        groups={sortGroups({ sort, onSort: sortBy, onReverse: reverse })}
      />
    </search>
  )
}
