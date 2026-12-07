import {
  GROUPING_LABELS,
  LIBRARY_VIEW_LABELS,
  LIBRARY_VIEWS,
  type Library as LibraryRecord,
  type LibrarySettings,
  type LibraryView,
  type MediaItem,
  SORT_DIRECTIONS,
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

import { Picker, ToolButton, ToolFold } from '@/layouts'
import { type FoldChoice, GRID_ACTIONS, type GridAction, foldLabelOf } from '@/layouts/gridKit'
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

// The sort's fold on a phone: every field, then both ways the chosen field runs, each ticked while in use.
const sortChoicesOf = ({ settings, onChange }: LibraryToolsProps): FoldChoice[] => {
  const parts = sortParts(settings.sort)
  const fields = sortFieldsFor(settings.kind).map((field) => ({
    key: field,
    label: SORT_FIELD_LABELS[field],
    isOn: field === parts.field,
    onPress: () => onChange({ sort: startingSort(field) }),
  }))
  if (parts.direction === null) return fields
  const { direction } = parts
  const directions = Object.values(SORT_DIRECTIONS).map((way) => ({
    key: way,
    label: SORT_DIRECTION_LABELS[parts.field][way],
    isOn: way === direction,
    onPress: () => way !== direction && onChange({ sort: reversedSort(settings.sort) }),
  }))
  return [...fields, ...directions]
}

// The sort as its folded button says it aloud: "Sort: Title, A to Z".
const sortLabelOf = (settings: LibrarySettings): string => {
  const parts = sortParts(settings.sort)
  return foldLabelOf({
    label: LIBRARY_COPY.sort,
    values: [
      SORT_FIELD_LABELS[parts.field],
      ...(parts.direction === null ? [] : [SORT_DIRECTION_LABELS[parts.field][parts.direction]]),
    ],
  })
}

/**
 * Sort and its direction, as the web's toolbar offers them: the library's type's own, so a
 * sort it cannot use is never offered. On a phone the two fold into one icon button, whose
 * sheet lists the fields and both directions.
 */
export const LibrarySort = ({ settings, onChange }: LibraryToolsProps) => {
  const parts = sortParts(settings.sort)
  return (
    <ToolFold
      accessibilityLabel={sortLabelOf(settings)}
      choices={sortChoicesOf({ settings, onChange })}
      icon={parts.direction ?? APP_ICONS.ascending}
      label={LIBRARY_COPY.sort}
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
      {parts.direction !== null && (
        <ToolButton
          accessibilityLabel={LIBRARY_COPY.order(
            SORT_DIRECTION_LABELS[parts.field][parts.direction],
          )}
          icon={parts.direction}
          label={SORT_DIRECTION_LABELS[parts.field][parts.direction]}
          onPress={() => onChange({ sort: reversedSort(settings.sort) })}
        />
      )}
    </ToolFold>
  )
}

// The view's fold on a phone: every view, then, in the grouped view, every grouping, each ticked while in use.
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
 * both into one icon button, whose sheet lists the views and then the groupings.
 */
export const LibraryViews = ({ settings, onChange }: LibraryToolsProps) => (
  <ToolFold
    accessibilityLabel={viewLabelOf(settings)}
    choices={viewChoicesOf({ settings, onChange })}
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
