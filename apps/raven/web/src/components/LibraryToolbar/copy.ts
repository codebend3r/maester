import { SHOW_LEVELS, type ShowLevel } from '@/lib/showLevels'

export const LIBRARY_TOOLBAR_COPY = {
  sortInstead: (direction: string) => `Sort ${direction.toLowerCase()} instead`,
  order: 'Order: ',
  orderGroup: 'Order',
  sortMenu: 'Sort and order',
  viewMenu: 'View options',
  search: (name: string) => `Search ${name}`,
  groupBy: 'Group by',
  ratedBy: 'Rated by',
  view: 'View',
  showBy: 'Show',
  levels: {
    [SHOW_LEVELS.shows]: 'Shows',
    [SHOW_LEVELS.seasons]: 'Seasons',
    [SHOW_LEVELS.episodes]: 'Episodes',
  } as const satisfies Record<ShowLevel, string>,
} as const
