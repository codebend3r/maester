import {
  type AlbumOrdering,
  MUSIC_ORDER_LABELS,
  MUSIC_SORTS,
  MUSIC_SORT_LABELS,
  type MusicSort,
  isMusicSort,
} from '@raven/core'
import { Button } from '@raven/ui'
import { COMMON_COPY, MUSIC_COPY } from '@/lib/copy'

type MusicSortPickerProps = Pick<AlbumOrdering, 'sort' | 'order'> & {
  onSort: (sort: MusicSort) => void
  // Asked to run the sort the other way.
  onReverse: () => void
  // The toolbar's own places for the two controls, which it lays out.
  sortClassName?: string
  orderClassName?: string
}

/**
 * What a list of albums is sorted by, and a button that runs it the other way, which a random
 * order has no use for. The two are the toolbar's own children, so it places each.
 */
export const MusicSortPicker = ({
  sort,
  order,
  onSort,
  onReverse,
  sortClassName,
  orderClassName,
}: MusicSortPickerProps) => (
  <>
    <label className={sortClassName}>
      <span className="visually-hidden">{COMMON_COPY.sort}</span>
      <select
        value={sort}
        onChange={(event) => {
          if (isMusicSort(event.target.value)) onSort(event.target.value)
        }}
      >
        {Object.values(MUSIC_SORTS).map((key) => (
          <option key={key} value={key}>
            {MUSIC_SORT_LABELS[key]}
          </option>
        ))}
      </select>
    </label>
    <Button
      icon={order}
      className={orderClassName}
      onClick={onReverse}
      disabled={sort === MUSIC_SORTS.random}
      aria-label={MUSIC_COPY.reverseOrder}
    >
      {MUSIC_ORDER_LABELS[order]}
    </Button>
  </>
)
