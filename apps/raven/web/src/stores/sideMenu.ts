import { create } from 'zustand'
import { keptInStorage, STORE_KEYS } from '@/stores/storage'

// The key that collapses or expands the side menu.
export const SIDE_MENU_KEY = 'b'

type SideMenu = {
  collapsed: boolean
  /**
   * Whether the group under Manage (Libraries, Streams and the rest) is
   * showing. It replaced `isManageFolded`, whose old default of open every
   * browser had saved, so a new name starts them all closed.
   */
  isManageOpen: boolean
  toggle: () => void
  toggleManage: () => void
}

/**
 * Whether the side menu is down to its icons, and whether its Manage group
 * is showing, kept across visits.
 */
export const useSideMenu = create<SideMenu>()(
  keptInStorage({
    key: STORE_KEYS.sideMenu,
    name: 'raven/sideMenu',
    state: (set) => ({
      collapsed: false,
      isManageOpen: false,
      toggle: () => set((current) => ({ collapsed: !current.collapsed })),
      toggleManage: () => set((current) => ({ isManageOpen: !current.isManageOpen })),
    }),
    keep: ({ collapsed, isManageOpen }) => ({ collapsed, isManageOpen }),
  }),
)
