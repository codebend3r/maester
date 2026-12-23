import {
  DESKTOP_EVENTS,
  DESKTOP_PLATFORMS,
  type DesktopEvent,
  type DesktopPlatform,
  PAGE_PATHS,
} from '@raven/core'
import { describe, expect, it } from 'bun:test'
import { type MenuEntry, menuTemplate, showRepeat } from '@/main/menu'

type SetupProps = { isDevelopment?: boolean; platform?: DesktopPlatform }

const setup = ({ isDevelopment = false, platform = DESKTOP_PLATFORMS.mac }: SetupProps = {}) => {
  const sent: DesktopEvent[] = []
  const devTools = { toggles: 0 }
  const help = { showLogs: 0, showCrashReports: 0, copyDiagnostics: 0 }
  const updates = { checks: 0 }
  const template = menuTemplate({
    appName: 'Raven',
    isDevelopment,
    platform,
    actions: {
      send: (event) => {
        sent.push(event)
      },
      toggleDevTools: () => {
        devTools.toggles += 1
      },
      showLogs: () => {
        help.showLogs += 1
      },
      showCrashReports: () => {
        help.showCrashReports += 1
      },
      copyDiagnostics: () => {
        help.copyDiagnostics += 1
      },
      checkForUpdates: () => {
        updates.checks += 1
      },
    },
  })
  return { template, sent, devTools, help, updates }
}

const everyItem = (entries: readonly MenuEntry[]): MenuEntry[] =>
  entries.flatMap((entry) => [entry, ...everyItem(entry.submenu ?? [])])

type TopLevelProps = {
  template: readonly MenuEntry[]
  name: string
}

const topLevel = ({ template, name }: TopLevelProps): MenuEntry => {
  const found = template.find((entry) => (entry.label ?? entry.role) === name)
  if (found === undefined) throw new Error(`no ${name} menu`)
  return found
}

const click = (entry: MenuEntry): void => {
  if (entry.click === undefined) throw new Error(`${entry.label ?? 'item'} has no click`)
  entry.click()
}

type ItemOfProps = { menu: MenuEntry; label: string }

const itemOf = ({ menu, label }: ItemOfProps): MenuEntry => {
  const found = (menu.submenu ?? []).find((entry) => entry.label === label)
  if (found === undefined) throw new Error(`no ${label} item`)
  return found
}

describe('menuTemplate', () => {
  it('lists the top menus in order', () => {
    const { template } = setup()
    expect(template.map((entry) => entry.label ?? entry.role)).toEqual([
      'Raven',
      'File',
      'Edit',
      'Playback',
      'View',
      'Window',
      'Help',
    ])
  })

  it('opens Settings with Command comma', () => {
    const { template, sent } = setup()
    const settings = itemOf({
      menu: topLevel({ template, name: 'Raven' }),
      label: 'Settings…',
    })
    expect(settings.accelerator).toBe('CommandOrControl+,')
    click(settings)
    expect(sent).toEqual([{ type: DESKTOP_EVENTS.navigate, to: PAGE_PATHS.settings }])
  })

  it('keeps the standard app menu roles', () => {
    const { template } = setup()
    expect(
      (topLevel({ template, name: 'Raven' }).submenu ?? []).map(
        (entry) => entry.role ?? entry.type ?? entry.label,
      ),
    ).toEqual([
      'about',
      'separator',
      'Settings…',
      'Check for Updates…',
      'separator',
      'hide',
      'hideOthers',
      'unhide',
      'separator',
      'quit',
    ])
  })

  it('checks for updates from the app menu, with no accelerator', () => {
    const { template, updates, sent } = setup()
    const check = itemOf({
      menu: topLevel({ template, name: 'Raven' }),
      label: 'Check for Updates…',
    })
    expect(check.id).toBe('check-for-updates')
    expect(check.accelerator).toBeUndefined()
    click(check)
    expect(updates.checks).toBe(1)
    expect(sent).toEqual([])
  })

  it('opens a link from Open Link… with Command L, the first of File', () => {
    const { template, sent } = setup()
    const file = topLevel({ template, name: 'File' })
    const labels = (file.submenu ?? []).map((entry) => entry.label ?? entry.role ?? entry.type)
    expect(labels).toEqual(['Open Link…', 'separator', 'close'])
    const openLink = itemOf({ menu: file, label: 'Open Link…' })
    expect(openLink.accelerator).toBe('CommandOrControl+L')
    click(openLink)
    expect(sent).toEqual([{ type: 'openLink' }])
  })

  it('ends the File menu with Close Window', () => {
    const { template } = setup()
    expect((topLevel({ template, name: 'File' }).submenu ?? []).at(-1)?.role ?? null).toBe('close')
  })

  it('keeps the standard Edit menu on every platform, so a password can be pasted', () => {
    Object.values(DESKTOP_PLATFORMS).forEach((platform) => {
      const { template } = setup({ platform })
      expect(topLevel({ template, name: 'Edit' }).role).toBe('editMenu')
    })
  })

  it('sends each Playback item as a player action, with no accelerators', () => {
    const { template, sent } = setup()
    const playback = topLevel({ template, name: 'Playback' })
    expect(
      everyItem(playback.submenu ?? []).filter((entry) => entry.accelerator !== undefined),
    ).toEqual([])
    everyItem(playback.submenu ?? [])
      .filter((entry) => entry.click !== undefined)
      .forEach(click)
    expect(sent).toEqual([
      { type: 'player', action: 'togglePlay' },
      { type: 'player', action: 'skipBack' },
      { type: 'player', action: 'skipForward' },
      { type: 'player', action: 'next' },
      { type: 'player', action: 'repeatOff' },
      { type: 'player', action: 'repeatOnce' },
      { type: 'player', action: 'repeatAlways' },
      { type: 'player', action: 'stats' },
    ])
  })

  it('lists the Playback items in order', () => {
    const { template } = setup()
    expect(
      (topLevel({ template, name: 'Playback' }).submenu ?? []).map(
        (entry) => entry.label ?? entry.type,
      ),
    ).toEqual([
      'Play or Pause',
      'Skip Back',
      'Skip Forward',
      'Next',
      'separator',
      'Repeat',
      'separator',
      'Video Info',
    ])
  })

  it('offers Repeat as Off, Once and Always, greyed on Off until a video is up', () => {
    const { template } = setup()
    const repeat = itemOf({ menu: topLevel({ template, name: 'Playback' }), label: 'Repeat' })
    expect(
      (repeat.submenu ?? []).map(({ label, type, checked, enabled }) => ({
        label,
        type,
        checked,
        enabled,
      })),
    ).toEqual([
      { label: 'Off', type: 'radio', checked: true, enabled: false },
      { label: 'Once', type: 'radio', checked: false, enabled: false },
      { label: 'Always', type: 'radio', checked: false, enabled: false },
    ])
  })

  it('sends stats from Video Info', () => {
    const { template, sent } = setup()
    click(itemOf({ menu: topLevel({ template, name: 'Playback' }), label: 'Video Info' }))
    expect(sent).toEqual([{ type: 'player', action: 'stats' }])
  })

  it('has no developer tools item when packaged', () => {
    const { template } = setup({ isDevelopment: false })
    expect(everyItem(template).map((entry) => entry.label)).not.toContain('Toggle Developer Tools')
  })

  it('adds Toggle Developer Tools to View when unpackaged', () => {
    const { template, devTools } = setup({ isDevelopment: true })
    const view = topLevel({ template, name: 'View' })
    expect((view.submenu ?? []).map((entry) => entry.role ?? entry.type ?? entry.label)).toEqual([
      'togglefullscreen',
      'separator',
      'Toggle Developer Tools',
    ])
    const tools = itemOf({ menu: view, label: 'Toggle Developer Tools' })
    expect(tools.accelerator).toBe('Alt+CommandOrControl+I')
    click(tools)
    expect(devTools.toggles).toBe(1)
  })

  it('sends skipForward from Skip Forward', () => {
    const { template, sent } = setup()
    click(itemOf({ menu: topLevel({ template, name: 'Playback' }), label: 'Skip Forward' }))
    expect(sent).toEqual([{ type: 'player', action: 'skipForward' }])
  })

  it('puts full screen under View and the standard window menu under Window', () => {
    const { template } = setup()
    expect((topLevel({ template, name: 'View' }).submenu ?? []).map((entry) => entry.role)).toEqual(
      ['togglefullscreen'],
    )
    expect(topLevel({ template, name: 'Window' }).role).toBe('windowMenu')
  })

  it('shows the keyboard shortcuts from Help', () => {
    const { template, sent } = setup()
    const help = topLevel({ template, name: 'Help' })
    expect(help.role).toBe('help')
    click(itemOf({ menu: help, label: 'Keyboard Shortcuts' }))
    expect(sent).toEqual([{ type: 'player', action: 'showShortcuts' }])
  })

  it('binds no single key, so the page keeps them', () => {
    const { template } = setup({ isDevelopment: true })
    const accelerators = everyItem(template).flatMap((entry) =>
      typeof entry.accelerator === 'string' ? [entry.accelerator] : [],
    )
    expect(accelerators.length).toBeGreaterThan(0)
    accelerators.forEach((accelerator) => {
      expect(accelerator).toMatch(/Command|Control|CommandOrControl/)
    })
  })

  it('ends Help with the logs, the crash reports and the diagnostics', () => {
    const { template, help } = setup()
    const menu = topLevel({ template, name: 'Help' })
    expect(
      (menu.submenu ?? []).map((entry) => ({
        label: entry.label ?? entry.type,
        id: entry.id ?? null,
        accelerator: entry.accelerator ?? null,
      })),
    ).toEqual([
      { label: 'Keyboard Shortcuts', id: null, accelerator: null },
      { label: 'separator', id: null, accelerator: null },
      { label: 'Show Logs', id: 'show-logs', accelerator: null },
      { label: 'Show Crash Reports', id: 'show-crash-reports', accelerator: null },
      { label: 'Copy Diagnostics', id: 'copy-diagnostics', accelerator: null },
    ])
    click(itemOf({ menu, label: 'Show Logs' }))
    expect(help).toEqual({ showLogs: 1, showCrashReports: 0, copyDiagnostics: 0 })
    click(itemOf({ menu, label: 'Show Crash Reports' }))
    expect(help).toEqual({ showLogs: 1, showCrashReports: 1, copyDiagnostics: 0 })
    click(itemOf({ menu, label: 'Copy Diagnostics' }))
    expect(help).toEqual({ showLogs: 1, showCrashReports: 1, copyDiagnostics: 1 })
  })
})

describe('showRepeat', () => {
  const builtMenu = () => {
    const items = new Map(
      everyItem(setup().template).flatMap((entry) =>
        entry.id === undefined
          ? []
          : [[entry.id, { checked: !!entry.checked, enabled: entry.enabled ?? true }] as const],
      ),
    )
    return {
      menu: { getMenuItemById: (id: string) => items.get(id) ?? null },
      ticks: () =>
        ['repeat-off', 'repeat-once', 'repeat-always'].map((id) => items.get(id) ?? null),
    }
  }

  it("ticks the playing video's repeat, and greys the menu once it goes", () => {
    const { menu, ticks } = builtMenu()
    showRepeat({ menu, repeat: 'always' })
    expect(ticks()).toEqual([
      { checked: false, enabled: true },
      { checked: false, enabled: true },
      { checked: true, enabled: true },
    ])
    showRepeat({ menu, repeat: null })
    expect(ticks()).toEqual([
      { checked: true, enabled: false },
      { checked: false, enabled: false },
      { checked: false, enabled: false },
    ])
  })

  it('does nothing before the menu is made', () => {
    expect(() => showRepeat({ menu: null, repeat: 'once' })).not.toThrow()
  })
})

describe('menuTemplate on Windows', () => {
  const windows = () => setup({ platform: DESKTOP_PLATFORMS.windows })

  type RolesOfProps = { template: readonly MenuEntry[]; name: string }

  const rolesOf = ({ template, name }: RolesOfProps) =>
    (topLevel({ template, name }).submenu ?? []).map(
      (entry) => entry.role ?? entry.type ?? entry.label,
    )

  it('has no app menu', () => {
    const { template } = windows()
    expect(template.map((entry) => entry.label ?? entry.role)).toEqual([
      'File',
      'Edit',
      'Playback',
      'View',
      'Window',
      'Help',
    ])
  })

  it('ends File with Settings, Check for Updates and Quit', () => {
    const { template } = windows()
    expect(rolesOf({ template, name: 'File' })).toEqual([
      'Open Link…',
      'separator',
      'Settings…',
      'Check for Updates…',
      'separator',
      'close',
      'quit',
    ])
  })

  it('keeps the accelerators', () => {
    const { template, sent, updates } = windows()
    const file = topLevel({ template, name: 'File' })
    expect(itemOf({ menu: file, label: 'Open Link…' }).accelerator).toBe('CommandOrControl+L')
    const settings = itemOf({ menu: file, label: 'Settings…' })
    expect(settings.accelerator).toBe('CommandOrControl+,')
    click(settings)
    click(itemOf({ menu: file, label: 'Check for Updates…' }))
    expect(sent).toEqual([{ type: DESKTOP_EVENTS.navigate, to: PAGE_PATHS.settings }])
    expect(updates.checks).toBe(1)
  })

  it('leaves out the roles only macOS has', () => {
    const roles = everyItem(windows().template).map((entry) => entry.role)
    ;['about', 'hide', 'hideOthers', 'unhide'].forEach((role) => {
      expect(roles).not.toContain(role)
    })
  })
})
