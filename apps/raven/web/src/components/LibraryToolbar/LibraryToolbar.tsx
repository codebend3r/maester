import {
  GROUPING_LABELS,
  LIBRARY_VIEWS,
  LIBRARY_VIEW_LABELS,
  RATING_SOURCE_ORDER,
  SORT_FIELD_NAMES,
  type LibrarySettings,
  type LibraryViewChange,
  SORT_DIRECTION_LABELS,
  SORT_FIELD_LABELS,
  groupingsFor,
  isMediaGroupBy,
  isRatingSource,
  isSortFieldName,
  reversedDirection,
  reversedSort,
  sortFieldsFor,
  sortParts,
  startingSort,
  viewsFor,
} from '@raven/core'
import { useId } from 'react'
import { BUTTON_TONES, Button, classNames } from '@raven/ui'
import { InLibrarySlot } from '@/components/LibrarySlot/LibrarySlot'
import { PlayButtons } from '@/components/PlayButtons/PlayButtons'
import { SelectButton } from '@/components/SelectButton/SelectButton'
import {
  type ShowLevelChoice,
  VIEW_ICONS,
  sortGroups,
  viewGroups,
} from '@/components/LibraryToolbar/toolbarMenus'
import { ToolbarMenu } from '@/components/ToolbarMenu/ToolbarMenu'
import { ToolbarSearch } from '@/components/ToolbarSearch/ToolbarSearch'
import { LIBRARY_SLOTS } from '@/stores/librarySlots'
import type { Search } from '@raven/ui/headless'
import { LIBRARY_TOOLBAR_COPY } from '@/components/LibraryToolbar/copy'
import styles from '@/components/LibraryToolbar/LibraryToolbar.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { RATING_SOURCE_LABELS } from '@/lib/ratingSources'
import { SHOW_LEVELS, isShowLevel } from '@/lib/showLevels'

type DirectionButtonProps = {
  sort: LibrarySettings['sort']
  onChange: (change: LibraryViewChange) => void
}

type DirectedSortParts = Exclude<ReturnType<typeof sortParts>, { direction: null }>

type DirectionButtonShownProps = DirectionButtonProps & { parts: DirectedSortParts }

/**
 * The button beside the sort that turns the order around, saying which way
 * it runs now; a field with no direction, as Random, has none.
 */
const DirectionButtonShown = ({ sort, parts, onChange }: DirectionButtonShownProps) => {
  const { field, direction } = parts
  const labels = SORT_DIRECTION_LABELS[field]
  return (
    <Button
      tone={BUTTON_TONES.ghost}
      icon={direction}
      className={styles.direction}
      title={LIBRARY_TOOLBAR_COPY.sortInstead(labels[reversedDirection(direction)])}
      onClick={() => onChange({ sort: reversedSort(sort) })}
    >
      <span className="visually-hidden">{LIBRARY_TOOLBAR_COPY.order}</span>
      {labels[direction]}
    </Button>
  )
}

const DirectionButton = ({ sort, onChange }: DirectionButtonProps) => {
  const parts = sortParts(sort)
  return (
    parts.direction !== null && (
      <DirectionButtonShown sort={sort} parts={parts} onChange={onChange} />
    )
  )
}

type ToolbarPickerProps<T extends string> = {
  // Where the toolbar's grid places it.
  className: string | undefined
  label: string
  value: T
  options: readonly T[]
  labels: Readonly<Record<T, string>>
  isOption: (value: string) => value is T
  onPick: (value: T) => void
}

// One of the toolbar's labelled choices: the sort, a rating sort's source, the grouping or the level.
const ToolbarPicker = <T extends string>({
  className,
  label,
  value,
  options,
  labels,
  isOption,
  onPick,
}: ToolbarPickerProps<T>) => {
  const id = useId()
  return (
    <div className={classNames([styles.picker, className])}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <select
        id={id}
        className={styles.select}
        value={value}
        onChange={(event) => isOption(event.target.value) && onPick(event.target.value)}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {labels[option]}
          </option>
        ))}
      </select>
    </div>
  )
}

type LibraryToolbarProps = {
  name: string
  search: Search
  settings: LibrarySettings
  onChange: (change: LibraryViewChange) => void
  playable: boolean
  onPlay: () => void
  onShuffle: () => void
  // A TV library's choice of what its page lists; any other has none.
  level?: ShowLevelChoice
}

/**
 * One row in the page's place for its tab's tools: search, what the library
 * is sorted on, whose scores a rating sort goes by, and beside it which way,
 * where that means something, what a
 * TV library lists and the grouping in the grouped view; at the far end
 * Select and the views as one segmented control. Play and Shuffle go to the
 * page's place for them, beside the library's name. Where the row runs out
 * of room the views fold into one View menu, and then the search takes a
 * row of its own. On a phone it is four squares beside the tabs' picker:
 * search, a Sort menu holding the direction too, the View menu holding what
 * a TV library lists and the grouping, and Select. Nothing scrolls sideways.
 * Sort, view and grouping are the library's own settings, already coherent
 * with its type, so the options are its type's: `onChange` gets just the one
 * that changed. Play and Shuffle are always there, and wait until there is
 * something to play; Select starts select mode in the scope the toolbar sits in.
 */
export const LibraryToolbar = ({
  name,
  search,
  settings,
  onChange,
  playable,
  onPlay,
  onShuffle,
  level,
}: LibraryToolbarProps) => {
  const sorted = sortParts(settings.sort)
  return (
    <>
      <InLibrarySlot name={LIBRARY_SLOTS.play}>
        <PlayButtons playable={playable} onPlay={onPlay} onShuffle={onShuffle} />
      </InLibrarySlot>
      <InLibrarySlot name={LIBRARY_SLOTS.tools}>
        <search className={styles.toolbar}>
          <div className={styles.row}>
            <ToolbarSearch
              search={search}
              label={LIBRARY_TOOLBAR_COPY.search(name)}
              placeholder={LIBRARY_TOOLBAR_COPY.search(name)}
              className={styles.search}
            />
            <ToolbarPicker
              className={styles.sort}
              label={COMMON_COPY.sort}
              value={sorted.field}
              options={sortFieldsFor(settings.kind)}
              labels={SORT_FIELD_LABELS}
              isOption={isSortFieldName}
              onPick={(field) => onChange({ sort: startingSort(field) })}
            />
            {sorted.field === SORT_FIELD_NAMES.rating && (
              <ToolbarPicker
                className={styles.source}
                label={LIBRARY_TOOLBAR_COPY.ratedBy}
                value={settings.ratingsSource}
                options={RATING_SOURCE_ORDER}
                labels={RATING_SOURCE_LABELS}
                isOption={isRatingSource}
                onPick={(ratingsSource) => onChange({ ratingsSource })}
              />
            )}
            <DirectionButton sort={settings.sort} onChange={onChange} />
            {level && (
              <ToolbarPicker
                className={styles.level}
                label={LIBRARY_TOOLBAR_COPY.showBy}
                value={level.level}
                options={Object.values(SHOW_LEVELS)}
                labels={LIBRARY_TOOLBAR_COPY.levels}
                isOption={isShowLevel}
                onPick={level.onChange}
              />
            )}
            {settings.view === LIBRARY_VIEWS.grouped && (
              <ToolbarPicker
                className={styles.group}
                label={LIBRARY_TOOLBAR_COPY.groupBy}
                value={settings.groupBy}
                options={groupingsFor(settings.kind)}
                labels={GROUPING_LABELS}
                isOption={isMediaGroupBy}
                onPick={(groupBy) => onChange({ groupBy })}
              />
            )}
            <ToolbarMenu
              className={styles.sortMenu}
              icon={sorted.direction ?? 'shuffle'}
              label={LIBRARY_TOOLBAR_COPY.sortMenu}
              groups={sortGroups({ settings, onChange })}
            />
            <fieldset className={styles.views}>
              <legend className="visually-hidden">{LIBRARY_TOOLBAR_COPY.view}</legend>
              {viewsFor(settings.kind).map((view) => (
                <Button
                  key={view}
                  tone={BUTTON_TONES.ghost}
                  icon={VIEW_ICONS[view]}
                  className={styles.view}
                  aria-label={LIBRARY_VIEW_LABELS[view]}
                  title={LIBRARY_VIEW_LABELS[view]}
                  aria-pressed={settings.view === view}
                  onClick={() => onChange({ view })}
                />
              ))}
            </fieldset>
            <ToolbarMenu
              className={styles.viewMenu}
              icon={VIEW_ICONS[settings.view]}
              label={LIBRARY_TOOLBAR_COPY.viewMenu}
              groups={viewGroups({ settings, onChange, level })}
            />
            <SelectButton className={styles.pick} />
          </div>
        </search>
      </InLibrarySlot>
    </>
  )
}
