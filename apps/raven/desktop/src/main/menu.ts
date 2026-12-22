import {
  DESKTOP_EVENTS,
  DESKTOP_PLATFORMS,
  type DesktopEvent,
  type DesktopPlatform,
  MENU_PLAYER_ACTIONS,
  type MenuPlayerAction,
  PAGE_PATHS,
  PLAY_REPEATS,
  type PlayRepeat,
} from '@raven/core'
import type { MenuItem, MenuItemConstructorOptions } from 'electron'

type MenuActions = {
  send: (event: DesktopEvent) => void
  toggleDevTools: () => void
  showLogs: () => void
  showCrashReports: () => void
  copyDiagnostics: () => void
  checkForUpdates: () => void
}

/**
 * Electron's item with a click that needs none of its arguments, so the template
 * can be clicked in tests; it is still a `MenuItemConstructorOptions`.
 */
export type MenuEntry = Omit<MenuItemConstructorOptions, 'click' | 'submenu'> & {
  click?: () => void
  submenu?: MenuEntry[]
}

const SEPARATOR = { type: 'separator' } as const satisfies MenuEntry

const PLAYBACK = [
  { label: 'Play or Pause', action: MENU_PLAYER_ACTIONS.togglePlay },
  { label: 'Skip Back', action: MENU_PLAYER_ACTIONS.skipBack },
  { label: 'Skip Forward', action: MENU_PLAYER_ACTIONS.skipForward },
  { label: 'Next', action: MENU_PLAYER_ACTIONS.next },
] as const satisfies readonly { label: string; action: MenuPlayerAction }[]

const REPEATS = [
  { repeat: PLAY_REPEATS.off, label: 'Off', action: MENU_PLAYER_ACTIONS.repeatOff },
  { repeat: PLAY_REPEATS.once, label: 'Once', action: MENU_PLAYER_ACTIONS.repeatOnce },
  { repeat: PLAY_REPEATS.always, label: 'Always', action: MENU_PLAYER_ACTIONS.repeatAlways },
] as const satisfies readonly {
  repeat: PlayRepeat
  label: string
  action: MenuPlayerAction
}[]

const repeatItemId = (repeat: PlayRepeat): string => `repeat-${repeat}`

// What of Electron's `Menu` and its items the tick needs.
type RepeatItem = Pick<MenuItem, 'checked' | 'enabled'>
type RepeatMenu = { getMenuItemById: (id: string) => RepeatItem | null }

type ShowRepeatProps = {
  menu: RepeatMenu | null
  // What the playing video does when it ends; null while no video is up.
  repeat: PlayRepeat | null
}

// Ticks the playing video's repeat in the Playback menu; with no video up it says Off and is greyed.
export const showRepeat = ({ menu, repeat }: ShowRepeatProps): void => {
  const ticked = repeat ?? PLAY_REPEATS.off
  REPEATS.forEach((entry) => {
    const item = menu?.getMenuItemById(repeatItemId(entry.repeat)) ?? null
    if (item === null) return
    item.enabled = repeat !== null
    item.checked = entry.repeat === ticked
  })
}

type MenuTemplateProps = {
  appName: string
  isDevelopment: boolean
  platform: DesktopPlatform
  actions: MenuActions
}

type AppMenusProps = Pick<MenuTemplateProps, 'appName' | 'platform' | 'actions'>

/**
 * The app's own items and the File menu. macOS puts the app's items in a menu of its own,
 * with the hide roles it alone keeps; Windows has no app menu, so they end the File menu
 * there.
 */
const appMenus = ({ appName, platform, actions }: AppMenusProps): MenuEntry[] => {
  const openLink = {
    label: 'Open Link…',
    accelerator: 'CommandOrControl+L',
    click: () => actions.send({ type: DESKTOP_EVENTS.openLink }),
  } as const satisfies MenuEntry
  const settings = {
    label: 'Settings…',
    accelerator: 'CommandOrControl+,',
    click: () => actions.send({ type: DESKTOP_EVENTS.navigate, to: PAGE_PATHS.settings }),
  } as const satisfies MenuEntry
  const checkForUpdates = {
    label: 'Check for Updates…',
    id: 'check-for-updates',
    click: actions.checkForUpdates,
  } as const satisfies MenuEntry

  switch (platform) {
    case DESKTOP_PLATFORMS.mac:
      return [
        {
          label: appName,
          submenu: [
            { role: 'about' },
            SEPARATOR,
            settings,
            checkForUpdates,
            SEPARATOR,
            { role: 'hide' },
            { role: 'hideOthers' },
            { role: 'unhide' },
            SEPARATOR,
            { role: 'quit' },
          ],
        },
        {
          label: 'File',
          submenu: [openLink, SEPARATOR, { role: 'close' }],
        },
      ]
    case DESKTOP_PLATFORMS.windows:
      return [
        {
          label: 'File',
          submenu: [
            openLink,
            SEPARATOR,
            settings,
            checkForUpdates,
            SEPARATOR,
            { role: 'close' },
            { role: 'quit' },
          ],
        },
      ]
    default: {
      const unreachable: never = platform
      return unreachable
    }
  }
}

/**
 * The menus from the spec's "Menus" table. Every accelerator holds a modifier:
 * single keys stay with the page, or a menu would take Space and the arrows from
 * the PIN field and the volume slider. Edit is the standard role: on macOS, Command C,
 * V, X and A reach the page only through its items, so without it nobody can paste a
 * password.
 */
export const menuTemplate = ({
  appName,
  isDevelopment,
  platform,
  actions,
}: MenuTemplateProps): MenuEntry[] => {
  const player = (action: MenuPlayerAction) => () =>
    actions.send({ type: DESKTOP_EVENTS.player, action })

  return [
    ...appMenus({ appName, platform, actions }),
    { label: 'Edit', role: 'editMenu' },
    {
      label: 'Playback',
      submenu: [
        ...PLAYBACK.map(({ label, action }) => ({ label, click: player(action) })),
        SEPARATOR,
        {
          label: 'Repeat',
          // Greyed until a player says what its video does (`showRepeat`).
          submenu: REPEATS.map(({ repeat, label, action }) => ({
            label,
            id: repeatItemId(repeat),
            type: 'radio' as const,
            checked: repeat === PLAY_REPEATS.off,
            enabled: false,
            click: player(action),
          })),
        },
        SEPARATOR,
        { label: 'Video Info', click: player(MENU_PLAYER_ACTIONS.stats) },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'togglefullscreen' },
        ...(isDevelopment
          ? [
              SEPARATOR,
              {
                label: 'Toggle Developer Tools',
                accelerator: 'Alt+CommandOrControl+I',
                click: actions.toggleDevTools,
              },
            ]
          : []),
      ],
    },
    { label: 'Window', role: 'windowMenu' },
    {
      label: 'Help',
      role: 'help',
      submenu: [
        { label: 'Keyboard Shortcuts', click: player('showShortcuts') },
        SEPARATOR,
        { label: 'Show Logs', id: 'show-logs', click: actions.showLogs },
        { label: 'Show Crash Reports', id: 'show-crash-reports', click: actions.showCrashReports },
        { label: 'Copy Diagnostics', id: 'copy-diagnostics', click: actions.copyDiagnostics },
      ],
    },
  ]
}
