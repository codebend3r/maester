import {
  type MediaSort,
  MEDIA_SORTS,
  reversedSort,
  SORT_DIRECTION_LABELS,
  SORT_FIELD_LABELS,
  type SortFieldName,
  sortParts,
  startingSort,
} from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import type { ReactNode } from 'react'
import { DirectionButton } from '@/components/DirectionButton/DirectionButton'
import { WATCH_COPY } from '@/downloads/DownloadsPage/copy'
import { LabelledSelect } from '@/downloads/DownloadsPage/LabelledSelect'
import { COMMON_COPY } from '@/lib/copy'
import { MANAGE_SORT_FIELDS, useDownloadsSort, WATCH_SORT_FIELDS } from '@/stores/downloadsSort'

type DirectionProps = { sort: MediaSort; onSort: (sort: MediaSort) => void }

// Turns the sort's order around; Random has no way to turn.
const Direction = ({ sort, onSort }: DirectionProps) => {
  const { field, direction } = sortParts(sort)
  return (
    direction !== null && (
      <DirectionButton
        direction={direction}
        labels={SORT_DIRECTION_LABELS[field]}
        onReverse={() => onSort(reversedSort(sort))}
      />
    )
  )
}

type SortBarProps = DirectionProps & {
  // The fields the menu offers, in its order.
  fields: readonly SortFieldName[]
  // Anything the sort adds after its direction, as Random's Shuffle.
  children?: ReactNode
}

// The sort, as a muted label before its choice, with the way it runs beside it.
const SortBar = ({ sort, onSort, fields, children }: SortBarProps) => {
  const { field } = sortParts(sort)
  const choose = (value: string) => {
    const chosen = fields.find((name) => name === value)
    if (chosen !== undefined) onSort(startingSort(chosen))
  }
  return (
    <LabelledSelect
      label={COMMON_COPY.sort}
      value={field}
      options={fields.map((name) => ({ value: name, label: SORT_FIELD_LABELS[name] }))}
      onChoose={choose}
    >
      <Direction sort={sort} onSort={onSort} />
      {children}
    </LabelledSelect>
  )
}

// Manage's sort: its titles by name or by the room they take, either way.
export const ManageSort = () => {
  const sort = useDownloadsSort((state) => state.manage)
  const setManage = useDownloadsSort((state) => state.setManage)
  return <SortBar sort={sort} onSort={setManage} fields={MANAGE_SORT_FIELDS} />
}

// Watch's sort: every field a library of files sorts on, and Shuffle while it is Random.
export const WatchSort = () => {
  const sort = useDownloadsSort((state) => state.watch)
  const setWatch = useDownloadsSort((state) => state.setWatch)
  const shuffle = useDownloadsSort((state) => state.shuffle)
  return (
    <SortBar sort={sort} onSort={setWatch} fields={WATCH_SORT_FIELDS}>
      {sort === MEDIA_SORTS.random && (
        <Button tone={BUTTON_TONES.ghost} icon="shuffle" onClick={shuffle}>
          {WATCH_COPY.shuffle}
        </Button>
      )}
    </SortBar>
  )
}
