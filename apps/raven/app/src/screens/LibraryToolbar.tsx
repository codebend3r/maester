import {
  GROUPING_LABELS,
  LIBRARY_VIEW_LABELS,
  LIBRARY_VIEWS,
  type Library as LibraryRecord,
  type LibrarySettings,
  type LibraryView,
  type MediaItem,
  SORT_DIRECTION_LABELS,
  SORT_FIELD_LABELS,
  groupingsFor,
  reversedSort,
  sortFieldsFor,
  sortParts,
  startingSort,
} from '@raven/core'
import type { IconName } from '@raven/ui/iconDrawings'
import { useRouter } from 'expo-router'

import { Picker, ToolFold } from '@/layouts'
import {
  type FoldChoice,
  type FoldTurn,
  GRID_ACTIONS,
  type GridAction,
  foldLabelOf,
  isRowView,
} from '@/layouts/gridKit'
import { hrefOf } from '@/routes'
import { LIBRARY_COPY } from '@/screens/copy'
import { shuffleDeal } from '@/screens/shuffleDeal'
import { appViewsFor } from '@/screens/useLibraryView'
import type { LibraryChoice } from '@/stores/libraryViews'
import { useVideoQueue } from '@/stores/videoQueue'
import { APP_ICONS } from '@/theme/icons'

// What each view's chip draws beside its name: the web's icons for the views.
const VIEW_ICONS = {
  [LIBRARY_VIEWS.grid]: APP_ICONS.grid,
  [LIBRARY_VIEWS.covers]: APP_ICONS.covers,
  [LIBRARY_VIEWS.list]: APP_ICONS.list,
  [LIBRARY_VIEWS.tiles]: APP_ICONS.tiles,
  [LIBRARY_VIEWS.grouped]: APP_ICONS.grouped,
} as const satisfies Record<LibraryView, IconName>

// What keeps a grouping's line of the View sheet apart from a view's.
const GROUPING_KEY = 'groupBy'

type UseShuffleActionProps = {
  library: LibraryRecord
  // What the shuffle deals from, read only as it is pressed.
  choicesOf: () => Promise<readonly MediaItem[]>
}

/**
 * Shuffle, the library's one action: the choices read as it is pressed, dealt into the device's
 * video queue, and the first of them played from where it was left, the player's Next and back
 * walking the rest of the deal. A read that fails leaves the queue as it was.
 */
export const useShuffleAction = ({ library, choicesOf }: UseShuffleActionProps): GridAction => {
  const router = useRouter()
  const start = useVideoQueue((queue) => queue.start)
  const shuffle = async () => {
    const { queue, target } = shuffleDeal({ choices: await choicesOf() })
    if (target === null) return
    start(queue)
    router.push(hrefOf(target))
  }
  return {
    key: GRID_ACTIONS.shuffle,
    accessibilityLabel: LIBRARY_COPY.shuffleLibrary(library.name),
    icon: APP_ICONS.shuffle,
    label: LIBRARY_COPY.shuffle,
    onPress: () => {
      shuffle().catch(() => undefined)
    },
  }
}

type LibraryToolsProps = {
  settings: LibrarySettings
  onChange: (change: LibraryChoice) => void
}

// The sort's list: every field the library sorts on, the one in use ticked.
const sortChoicesOf = ({ settings, onChange }: LibraryToolsProps): FoldChoice[] =>
  sortFieldsFor(settings.kind).map((field) => ({
    key: field,
    label: SORT_FIELD_LABELS[field],
    isOn: field === sortParts(settings.sort).field,
    onPress: () => onChange({ sort: startingSort(field) }),
  }))

// The way the sort runs, and the press that turns it round; none for a random order.
const sortTurnOf = ({ settings, onChange }: LibraryToolsProps): FoldTurn | null => {
  const { field, direction } = sortParts(settings.sort)
  if (direction === null) return null
  const label = SORT_DIRECTION_LABELS[field][direction]
  return {
    label,
    accessibilityLabel: LIBRARY_COPY.order(label),
    icon: direction,
    onPress: () => onChange({ sort: reversedSort(settings.sort) }),
  }
}

// The sort as its button says it aloud: "Sort: Title".
const sortLabelOf = (settings: LibrarySettings): string =>
  foldLabelOf({
    label: LIBRARY_COPY.sort,
    values: [SORT_FIELD_LABELS[sortParts(settings.sort).field]],
  })

/**
 * Sort and its direction, as the web's toolbar offers them: the library's type's own, so a
 * sort it cannot use is never offered. Under the thumb each is a control of its own: on a
 * phone the sort is a button naming the field in use, whose sheet lists the fields alone, and
 * the direction a button beside it that turns the order round. On a TV one pill says both, and
 * its panel's line in use, pressed again, turns it round.
 */
export const LibrarySort = ({ settings, onChange }: LibraryToolsProps) => {
  const parts = sortParts(settings.sort)
  return (
    <ToolFold
      accessibilityLabel={sortLabelOf(settings)}
      choices={sortChoicesOf({ settings, onChange })}
      icon={APP_ICONS.sort}
      label={LIBRARY_COPY.sort}
      text={SORT_FIELD_LABELS[parts.field]}
      turn={sortTurnOf({ settings, onChange })}
    >
      <Picker
        icon={APP_ICONS.ascending}
        label={LIBRARY_COPY.sort}
        onChoose={(field) => onChange({ sort: startingSort(field) })}
        options={sortFieldsFor(settings.kind).map((field) => ({
          key: field,
          label: SORT_FIELD_LABELS[field],
        }))}
        value={parts.field}
      />
    </ToolFold>
  )
}

// The view's list: every view, then, in the grouped view, every grouping, each ticked while in use.
const viewChoicesOf = ({ settings, onChange }: LibraryToolsProps): FoldChoice[] => {
  const views = appViewsFor(settings.kind).map((view) => ({
    key: view,
    label: LIBRARY_VIEW_LABELS[view],
    isOn: view === settings.view,
    onPress: () => onChange({ view }),
  }))
  if (settings.view !== LIBRARY_VIEWS.grouped) return views
  const groupings = groupingsFor(settings.kind).map((grouping) => ({
    key: `${GROUPING_KEY}:${grouping}`,
    label: LIBRARY_COPY.groupedBy(GROUPING_LABELS[grouping]),
    isOn: grouping === settings.groupBy,
    onPress: () => onChange({ groupBy: grouping }),
  }))
  return [...views, ...groupings]
}

// The view as its folded button says it aloud: "View: Grouped, Genre".
const viewLabelOf = (settings: LibrarySettings): string =>
  foldLabelOf({
    label: LIBRARY_COPY.view,
    values: [
      LIBRARY_VIEW_LABELS[settings.view],
      ...(settings.view === LIBRARY_VIEWS.grouped ? [GROUPING_LABELS[settings.groupBy]] : []),
    ],
  })

/**
 * View and, in the grouped view, the grouping, as the web's toolbar offers them, each the
 * library's type's own. A wide touch window draws the views as a run of buttons; a phone folds
 * both into one icon button and a TV into one pill, listing the views and then the groupings, and
 * on a TV the size of the cards.
 */
export const LibraryViews = ({ settings, onChange }: LibraryToolsProps) => (
  <ToolFold
    accessibilityLabel={viewLabelOf(settings)}
    choices={viewChoicesOf({ settings, onChange })}
    hasSizes={!isRowView(settings.view)}
    icon={VIEW_ICONS[settings.view]}
    label={LIBRARY_COPY.view}
  >
    <Picker
      icon={VIEW_ICONS[settings.view]}
      isIconOnly
      isSegmented
      label={LIBRARY_COPY.view}
      onChoose={(view) => onChange({ view })}
      options={appViewsFor(settings.kind).map((view) => ({
        key: view,
        label: LIBRARY_VIEW_LABELS[view],
        icon: VIEW_ICONS[view],
      }))}
      value={settings.view}
    />
    {settings.view === LIBRARY_VIEWS.grouped && (
      <Picker
        icon={APP_ICONS.grouped}
        isIconOnly
        label={LIBRARY_COPY.groupBy}
        onChoose={(groupBy) => onChange({ groupBy })}
        options={groupingsFor(settings.kind).map((grouping) => ({
          key: grouping,
          label: GROUPING_LABELS[grouping],
        }))}
        value={settings.groupBy}
      />
    )}
  </ToolFold>
)
