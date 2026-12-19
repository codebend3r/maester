import {
  type AlbumOrdering,
  MUSIC_ORDER_LABELS,
  MUSIC_SORT_LABELS,
  MUSIC_SORTS,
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

// The web's sort, as a picker of its own.
const AlbumsSortPicker = ({ listed, onChange }: AlbumsSortProps) => (
  <Picker
    icon={APP_ICONS.ascending}
    label={ALBUMS_SORT_COPY.sort}
    onChoose={(sort) => onChange(albumOrderingOf(sort))}
    options={SORT_OPTIONS}
    value={listed.sort}
  />
)

// Which way the sort runs, as a button of its own; Randomly has no way, so it has none.
const AlbumsOrder = ({ listed, onChange }: AlbumsSortProps) =>
  listed.sort !== MUSIC_SORTS.random && (
    <ToolButton
      accessibilityLabel={ALBUMS_SORT_COPY.reverse(MUSIC_ORDER_LABELS[listed.order])}
      icon={listed.order}
      label={MUSIC_ORDER_LABELS[listed.order]}
      onPress={() => onChange({ ...listed, order: reversedDirection(listed.order) })}
    />
  )

// The web's sort and its direction, the direction hidden for Randomly, which has none.
export const AlbumsSort = ({ listed, onChange }: AlbumsSortProps) => (
  <>
    <AlbumsSortPicker listed={listed} onChange={onChange} />
    <AlbumsOrder listed={listed} onChange={onChange} />
  </>
)

// The sort's sheet on a phone: every sort, the one in use ticked. The direction is never in it.
const albumSortChoicesOf = ({ listed, onChange }: AlbumsSortProps): FoldChoice[] =>
  SORT_OPTIONS.map(({ key, label }) => ({
    key,
    label,
    isOn: key === listed.sort,
    onPress: () => onChange(albumOrderingOf(key)),
  }))

// The sort as its button says it aloud: "Sort: Release Date".
const albumSortLabelOf = (listed: AlbumOrdering): string =>
  foldLabelOf({ label: ALBUMS_SORT_COPY.sort, values: [MUSIC_SORT_LABELS[listed.sort]] })

/**
 * The sort and its direction on a library's Albums page, each a control of its own at every
 * width: on a phone the sort is a button naming the sort in use, whose sheet lists the sorts
 * alone, and the direction a button beside it.
 */
export const AlbumsSortFold = ({ listed, onChange }: AlbumsSortProps) => (
  <ToolFold
    accessibilityLabel={albumSortLabelOf(listed)}
    choices={albumSortChoicesOf({ listed, onChange })}
    icon={APP_ICONS.sort}
    label={ALBUMS_SORT_COPY.sort}
    text={MUSIC_SORT_LABELS[listed.sort]}
    beside={<AlbumsOrder listed={listed} onChange={onChange} />}
  >
    <AlbumsSortPicker listed={listed} onChange={onChange} />
  </ToolFold>
)
