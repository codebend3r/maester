import {
  HOME_COPY,
  LIBRARY_PAGE_COPY,
  SEARCH_COPY,
  SETTINGS_COPY,
  WREN_ICONS,
  type WrenIconName,
} from '@raven/wren'
import { WREN_ROUTES, WREN_TABS } from '@raven/wren-native/headless'

import type { WrenTab } from '@/shell/tabState'

type TabPlace = { label: string; icon: WrenIconName; path: string }

// The four tabs, in the bar's order, as the phone's tab bar and the tablet's sidebar name and draw them.
export const TAB_PLACES = {
  [WREN_TABS.home]: { label: HOME_COPY.title, icon: WREN_ICONS.home, path: WREN_ROUTES.home },
  [WREN_TABS.library]: {
    label: LIBRARY_PAGE_COPY.title,
    icon: WREN_ICONS.library,
    path: WREN_ROUTES.library,
  },
  [WREN_TABS.search]: {
    label: SEARCH_COPY.title,
    icon: WREN_ICONS.search,
    path: WREN_ROUTES.search,
  },
  [WREN_TABS.settings]: {
    label: SETTINGS_COPY.title,
    icon: WREN_ICONS.settings,
    path: WREN_ROUTES.settings,
  },
} as const satisfies Record<WrenTab, TabPlace>
