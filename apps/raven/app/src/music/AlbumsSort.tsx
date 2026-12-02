import {
  type AlbumOrdering,
  MUSIC_ORDER_LABELS,
  MUSIC_SORT_LABELS,
  MUSIC_SORTS,
  albumOrderingOf,
  reversedDirection,
} from '@raven/core'

import { Picker, ToolButton } from '@/layouts'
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
