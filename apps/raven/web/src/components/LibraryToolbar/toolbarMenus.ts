import {
  GROUPING_LABELS,
  LIBRARY_VIEWS,
  LIBRARY_VIEW_LABELS,
  RATING_SOURCE_ORDER,
  SORT_FIELD_NAMES,
  type LibrarySettings,
  type LibraryView,
  type LibraryViewChange,
  SORT_DIRECTIONS,
  SORT_DIRECTION_LABELS,
  SORT_FIELD_LABELS,
  groupingsFor,
  reversedSort,
  sortFieldsFor,
  sortParts,
  startingSort,
  viewsFor,
} from '@raven/core'
import type { IconName } from '@raven/ui'
import { LIBRARY_TOOLBAR_COPY } from '@/components/LibraryToolbar/copy'
import type { ToolbarMenuGroup } from '@/components/ToolbarMenu/ToolbarMenu'
import { COMMON_COPY } from '@/lib/copy'
import { RATING_SOURCE_LABELS } from '@/lib/ratingSources'
import { SHOW_LEVELS, type ShowLevel } from '@/lib/showLevels'

export const VIEW_ICONS = {
  [LIBRARY_VIEWS.grid]: 'grid',
  [LIBRARY_VIEWS.covers]: 'covers',
  [LIBRARY_VIEWS.list]: 'list',
  [LIBRARY_VIEWS.tiles]: 'tiles',
  [LIBRARY_VIEWS.grouped]: 'grouped',
} as const satisfies Record<LibraryView, IconName>

// What a TV library's page lists, and how to list another level.
export type ShowLevelChoice = { level: ShowLevel; onChange: (level: ShowLevel) => void }

type MenuProps = {
  settings: LibrarySettings
  onChange: (change: LibraryViewChange) => void
}

// Which way the sort runs, where its field has a direction: the other way reverses it.
const orderGroups = ({ settings, onChange }: MenuProps): ToolbarMenuGroup[] => {
  const parts = sortParts(settings.sort)
  if (parts.direction === null) return []
  return [
    {
      label: LIBRARY_TOOLBAR_COPY.orderGroup,
      choices: Object.values(SORT_DIRECTIONS).map((direction) => ({
        key: direction,
        label: SORT_DIRECTION_LABELS[parts.field][direction],
        icon: direction,
        isChosen: direction === parts.direction,
        onPick: () => {
          if (direction !== parts.direction) onChange({ sort: reversedSort(settings.sort) })
        },
      })),
    },
  ]
}

// Whose scores a rating sort goes by; any other sort has no source to pick.
const sourceGroups = ({ settings, onChange }: MenuProps): ToolbarMenuGroup[] =>
  sortParts(settings.sort).field === SORT_FIELD_NAMES.rating
    ? [
        {
          label: LIBRARY_TOOLBAR_COPY.ratedBy,
          choices: RATING_SOURCE_ORDER.map((ratingsSource) => ({
            key: ratingsSource,
            label: RATING_SOURCE_LABELS[ratingsSource],
            isChosen: ratingsSource === settings.ratingsSource,
            onPick: () => onChange({ ratingsSource }),
          })),
        },
      ]
    : []

// A phone's Sort menu: what the library is sorted on, a rating sort's source and, where that means something, which way.
export const sortGroups = ({ settings, onChange }: MenuProps): ToolbarMenuGroup[] => [
  {
    label: COMMON_COPY.sort,
    choices: sortFieldsFor(settings.kind).map((field) => ({
      key: field,
      label: SORT_FIELD_LABELS[field],
      isChosen: field === sortParts(settings.sort).field,
      onPick: () => onChange({ sort: startingSort(field) }),
    })),
  },
  ...sourceGroups({ settings, onChange }),
  ...orderGroups({ settings, onChange }),
]

// What a TV library lists: its shows, their seasons or their episodes.
const levelGroups = ({ level, onChange }: ShowLevelChoice): ToolbarMenuGroup[] => [
  {
    label: LIBRARY_TOOLBAR_COPY.showBy,
    choices: Object.values(SHOW_LEVELS).map((option) => ({
      key: option,
      label: LIBRARY_TOOLBAR_COPY.levels[option],
      isChosen: option === level,
      onPick: () => onChange(option),
    })),
  },
]

// The groupings the grouped view offers.
const groupingGroups = ({ settings, onChange }: MenuProps): ToolbarMenuGroup[] => [
  {
    label: LIBRARY_TOOLBAR_COPY.groupBy,
    choices: groupingsFor(settings.kind).map((groupBy) => ({
      key: groupBy,
      label: GROUPING_LABELS[groupBy],
      isChosen: groupBy === settings.groupBy,
      onPick: () => onChange({ groupBy }),
    })),
  },
]

type ViewGroupsProps = MenuProps & { level: ShowLevelChoice | undefined }

// The View menu: what a TV library lists, each view the library has, and the grouping in the grouped view.
export const viewGroups = ({ settings, onChange, level }: ViewGroupsProps): ToolbarMenuGroup[] => [
  ...(level ? levelGroups(level) : []),
  {
    label: LIBRARY_TOOLBAR_COPY.view,
    choices: viewsFor(settings.kind).map((view) => ({
      key: view,
      label: LIBRARY_VIEW_LABELS[view],
      icon: VIEW_ICONS[view],
      isChosen: view === settings.view,
      onPick: () => onChange({ view }),
    })),
  },
  ...(settings.view === LIBRARY_VIEWS.grouped ? groupingGroups({ settings, onChange }) : []),
]
