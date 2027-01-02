import { test } from '@playwright/test'
import {
  AUDIO_DEVICES,
  DEFAULT_OUTPUT_SETTINGS,
  DESKTOP_PLATFORMS,
  DESKTOP_REPLIES,
  DESKTOP_REQUESTS,
  type DesktopPlatform,
  type DesktopReply,
  type DesktopRequest,
  DOWNLOAD_ARTWORK_KINDS,
  DOWNLOAD_KINDS,
  DOWNLOAD_STATUS_KINDS,
  type DownloadView,
  PAGE_PATHS,
  RAVEN_DESKTOP_BRIDGE_KEY,
  libraryTabPath,
} from '@raven/core'
import { SETTINGS_SECTIONS, type SettingsSectionId } from '@raven/ui/headless'
import { expectNoAxeViolations } from '@tooling/web/axe'

const GB = 1_000_000_000
const LIBRARY_ID = 1

const DOWNLOAD: DownloadView = {
  downloadId: '0a000000-0000-4000-8000-000000000001',
  serverId: '0b000000-0000-4000-8000-000000000001',
  fromServerId: null,
  label: 'S01E01 Low Tide',
  group: { kind: DOWNLOAD_KINDS.season, key: 'show:4', title: 'Lantern Bay', order: 10_001 },
  serverName: 'raven',
  size: 2 * GB,
  status: { kind: DOWNLOAD_STATUS_KINDS.queued },
  shouldAutoDelete: false,
  watched: null,
  deletesAt: null,
  isLocked: false,
  artwork: { kind: DOWNLOAD_ARTWORK_KINDS.poster, itemId: 4, version: 'v1' },
  pictures: { art: null, logo: null },
  library: null,
  facts: {
    year: 2022,
    score: 8.7,
    bitrate: 6_000_000,
    pixels: 2_073_600,
    addedAt: '2026-10-16T00:00:00.000Z',
    changedAt: '2026-10-16T00:00:00.000Z',
  },
  createdAt: 1_700_000_000_000,
  track: null,
}

type Replies = Partial<Record<DesktopRequest['type'], DesktopReply>>

/**
 * What the main process answers in this suite, whose page runs in a browser: one download on its
 * way and the computer's space. It says done to everything else, as it does to a plain command.
 */
const REPLIES = {
  [DESKTOP_REQUESTS.listDownloads]: {
    type: DESKTOP_REPLIES.downloads,
    downloads: [DOWNLOAD],
    shouldAutoDeleteByDefault: false,
  },
  [DESKTOP_REQUESTS.readSpace]: {
    type: DESKTOP_REPLIES.space,
    space: { free: 412 * GB, total: 1000 * GB, used: 34 * GB },
  },
  [DESKTOP_REQUESTS.readOutput]: {
    type: DESKTOP_REPLIES.output,
    output: DEFAULT_OUTPUT_SETTINGS,
    devices: [{ name: AUDIO_DEVICES.auto, description: 'Built-in Output' }],
    isEngineReady: true,
  },
  [DESKTOP_REQUESTS.readUpdates]: {
    type: DESKTOP_REPLIES.updates,
    status: { isEnabled: true, current: '0.12.3', checkedAt: null, latest: null, problem: null },
  },
} as const satisfies Replies

const DONE = { type: DESKTOP_REPLIES.done } as const satisfies DesktopReply

const HOME = '/'
const SECTION_PARAM = 'tab'

const sectionPath = (section: SettingsSectionId): string =>
  `${PAGE_PATHS.settings}?${SECTION_PARAM}=${section}`

// The sections of Settings the desktop app adds rows to.
const DESKTOP_SECTIONS = [
  SETTINGS_SECTIONS.playback,
  SETTINGS_SECTIONS.audio,
  SETTINGS_SECTIONS.downloads,
  SETTINGS_SECTIONS.about,
] as const

const DOWNLOADS_TAB = 'downloads'

const PATHS: readonly string[] = [
  HOME,
  libraryTabPath({ libraryId: LIBRARY_ID, tab: DOWNLOADS_TAB }),
  ...DESKTOP_SECTIONS.map(sectionPath),
]

type Case = { name: string; platform: DesktopPlatform; path: string; replies: Replies }

const CASES: readonly Case[] = [
  ...PATHS.map((path) => ({ name: path, platform: DESKTOP_PLATFORMS.mac, path, replies: REPLIES })),
  // Windows draws its own title bar, which every page wears alike.
  { name: 'Home on Windows', platform: DESKTOP_PLATFORMS.windows, path: HOME, replies: REPLIES },
  {
    name: 'settings the main process could not read',
    platform: DESKTOP_PLATFORMS.mac,
    path: sectionPath(SETTINGS_SECTIONS.audio),
    replies: {},
  },
]

// What the page hands the bridge to ask the main process for something.
type BridgeRequest = { type: string }

CASES.forEach(({ name, platform, path, replies }) =>
  test(`${name} has no axe-core violations`, async ({ page }) => {
    await page.addInitScript(
      ({ key, answers, done, system }) => {
        Reflect.set(window, key, {
          platform: system,
          request: async ({ type }: BridgeRequest) => Reflect.get(answers, type) ?? done,
          subscribe: () => () => undefined,
        })
      },
      { key: RAVEN_DESKTOP_BRIDGE_KEY, answers: replies, done: DONE, system: platform },
    )
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await expectNoAxeViolations({ page })
  }),
)
