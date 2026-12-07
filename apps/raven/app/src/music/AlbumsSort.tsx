import {
  type AlbumOrdering,
  MUSIC_ORDER_LABELS,
  MUSIC_SORT_LABELS,
  MUSIC_SORTS,
  SORT_DIRECTIONS,
  albumOrderingOf,
  reversedDirection,
} from '@raven/core'

import { Picker, ToolButton, ToolFold } from '@/layouts'
import { type FoldChoice, foldLabelOf } from '@/layouts/gridKit'
import { ALBUMS_SORT_COPY } from '@/music/copy'
import { APP_ICONS } from '@/theme/icons'

const SORT_OPTIONS = Object.values(MUSIC_SORTS).map((sort) => ({
  key: sort,
  label: MUSIC_SORT_LABELS[sort],
}))

type AlbumsSortProps = { listed: AlbumOrdering; onChange: (listed: AlbumOrdering) => void }

// The web's sort and its direction, the direction hidden for Randomly, which has none.
export const AlbumsSort = ({ listed, onChange }: AlbumsSortProps) => (
  <>
    <Picker
      icon={APP_ICONS.ascending}
      label={ALBUMS_SORT_COPY.sort}
      onChoose={(sort) => onChange(albumOrderingOf(sort))}
      options={SORT_OPTIONS}
      value={listed.sort}
    />
    {listed.sort !== MUSIC_SORTS.random && (
      <ToolButton
        accessibilityLabel={ALBUMS_SORT_COPY.reverse(MUSIC_ORDER_LABELS[listed.order])}
        icon={listed.order}
        label={MUSIC_ORDER_LABELS[listed.order]}
        onPress={() => onChange({ ...listed, order: reversedDirection(listed.order) })}
      />
    )}
  </>
)

// The sort's fold on a phone: every sort, then both directions unless it is Randomly, each ticked while in use.
const albumSortChoicesOf = ({ listed, onChange }: AlbumsSortProps): FoldChoice[] => {
  const sorts = SORT_OPTIONS.map(({ key, label }) => ({
    key,
    label,
    isOn: key === listed.sort,
    onPress: () => onChange(albumOrderingOf(key)),
  }))
  if (listed.sort === MUSIC_SORTS.random) return sorts
  const orders = Object.values(SORT_DIRECTIONS).map((order) => ({
    key: order,
    label: MUSIC_ORDER_LABELS[order],
    isOn: order === listed.order,
    onPress: () => onChange({ ...listed, order }),
  }))
  return [...sorts, ...orders]
}

// The sort as its folded button says it aloud: "Sort: Release Date, Descending".
const albumSortLabelOf = (listed: AlbumOrdering): string =>
  foldLabelOf({
    label: ALBUMS_SORT_COPY.sort,
    values: [
      MUSIC_SORT_LABELS[listed.sort],
      ...(listed.sort === MUSIC_SORTS.random ? [] : [MUSIC_ORDER_LABELS[listed.order]]),
    ],
  })

/**
 * The sort and its direction on a library's Albums page, which a phone folds into one icon
 * button whose sheet lists every sort and both directions.
 */
export const AlbumsSortFold = ({ listed, onChange }: AlbumsSortProps) => (
  <ToolFold
    accessibilityLabel={albumSortLabelOf(listed)}
    choices={albumSortChoicesOf({ listed, onChange })}
    icon={listed.order}
    label={ALBUMS_SORT_COPY.sort}
  >
    <AlbumsSort listed={listed} onChange={onChange} />
  </ToolFold>
)
