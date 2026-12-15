import { WREN_ICONS, type WrenIconName } from '@raven/wren'
import {
  HOME_COPY,
  LIBRARY_PAGE_COPY,
  SEARCH_COPY,
  SETTINGS_COPY,
  SHARED_CATEGORIES,
} from '@raven/wren'
import { type CollectionKind, WREN_ROUTES, collectionPath } from '@/routes'

// One place the tab bar, the sidebar or Library opens: its name, its drawing and its address.
export type Place = { label: string; icon: WrenIconName; path: string }

// The four tabs, as the tab bar and the sidebar both name and draw them.
export const TAB_PLACES = {
  home: { label: HOME_COPY.title, icon: WREN_ICONS.home, path: WREN_ROUTES.home },
  library: { label: LIBRARY_PAGE_COPY.title, icon: WREN_ICONS.library, path: WREN_ROUTES.library },
  search: { label: SEARCH_COPY.title, icon: WREN_ICONS.search, path: WREN_ROUTES.search },
  settings: { label: SETTINGS_COPY.title, icon: WREN_ICONS.settings, path: WREN_ROUTES.settings },
} as const satisfies Record<string, Place>

// The four tabs, in the bar's order.
export const TABS = [
  TAB_PLACES.home,
  TAB_PLACES.library,
  TAB_PLACES.search,
  TAB_PLACES.settings,
] as const satisfies readonly Place[]

// One of Library's categories as a place: its kind beside its name, drawing and address.
type LibraryPlace = Place & { kind: CollectionKind }

/**
 * Library's categories, in the order Library and the sidebar list them: Raven's seven music
 * tabs in Raven's order, then Songs; the apps' Downloads is left out, since a browser keeps none.
 */
export const LIBRARY_PLACES: readonly LibraryPlace[] = SHARED_CATEGORIES.map((category) => ({
  ...category,
  path: collectionPath(category.kind),
}))
