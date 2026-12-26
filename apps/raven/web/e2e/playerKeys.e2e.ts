import { expect, type Page } from '@playwright/test'
import { seasonLabel, shortcutRows, skipLabelOf, stepSpeed } from '@raven/core'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import {
  PLAYER_COPY,
  PLAYER_MENUS,
  ESCAPE_KEY,
  PLAY_PAUSE_KEY,
  closeMenu,
  control,
  expectAdvancing,
  isPaused,
  openMenu,
  pauseByKey,
  playEpisode,
  switchChoice,
  test,
  timeOf,
} from '@/e2e/playerView'

const { cues } = FIXTURE_SERVER.show

// The player's keys, as a keyboard sends them.
const KEYS = {
  space: 'Space',
  back: 'ArrowLeft',
  forward: 'ArrowRight',
  louder: 'ArrowUp',
  quieter: 'ArrowDown',
  mute: 'm',
  faster: '>',
  slower: '<',
  subtitles: 'c',
  further: 'l',
  backAgain: 'j',
  start: 'Home',
  shortcuts: '?',
} as const

// The number key that jumps half way through.
const HALF_WAY = { key: '5', fraction: 0.5 } as const

// How far one arrow skips, and how much one changes the volume by.
const SKIP_SECONDS = 10
const VOLUME_STEP = 0.05

// How near a seek lands to where it was sent: a keyframe's worth.
const SEEK_SLACK_SECONDS = 2.5

// Longer than the second within which another skip the same way goes further.
const BETWEEN_SKIPS_MS = 1_200

// Long enough for a key the player took to have paused the picture.
const HOLD_MS = 1_000

type PageProps = { page: Page }

type Sound = { volume: number; isMuted: boolean; rate: number; duration: number }

// What the video element itself is set to, which is what the keys change.
const soundOf = ({ page }: PageProps): Promise<Sound> =>
  page.locator('video').evaluate((element: HTMLVideoElement) => ({
    volume: element.volume,
    isMuted: element.muted,
    rate: element.playbackRate,
    duration: element.duration,
  }))

type ExpectNearProps = PageProps & { seconds: number }

const expectNear = ({ page, seconds }: ExpectNearProps) =>
  expect
    .poll(async () => Math.abs((await timeOf({ page })) - seconds))
    .toBeLessThan(SEEK_SLACK_SECONDS)

test.describe("The player's keys", () => {
  test('skip with the arrows, jump with a number and go back to the start with Home', async ({
    page,
  }) => {
    await playEpisode({ page, number: 1 })
    await pauseByKey({ page })
    const start = await timeOf({ page })

    await page.keyboard.press(KEYS.forward)
    await expectNear({ page, seconds: start + SKIP_SECONDS })
    await page.waitForTimeout(BETWEEN_SKIPS_MS)
    await page.keyboard.press(KEYS.back)
    await expectNear({ page, seconds: start })

    const { duration } = await soundOf({ page })
    expect(Number.isFinite(duration)).toBe(true)
    await page.keyboard.press(HALF_WAY.key)
    await expectNear({ page, seconds: duration * HALF_WAY.fraction })

    await page.keyboard.press(KEYS.start)
    await expect.poll(() => timeOf({ page })).toBeLessThan(SEEK_SLACK_SECONDS)
  })

  test('say how far each skip went as quick presses go further', async ({ page }) => {
    await playEpisode({ page, number: 1 })
    await pauseByKey({ page })
    const start = await timeOf({ page })

    await page.keyboard.press(KEYS.forward)
    await expect(page.getByText(skipLabelOf({ direction: 1, seconds: SKIP_SECONDS }))).toBeVisible()
    await page.keyboard.press(KEYS.further)
    await expect(
      page.getByText(skipLabelOf({ direction: 1, seconds: 2 * SKIP_SECONDS })),
    ).toBeVisible()
    await expectNear({ page, seconds: start + 3 * SKIP_SECONDS })
    // Turning round starts the count over.
    await page.keyboard.press(KEYS.backAgain)
    await expect(
      page.getByText(skipLabelOf({ direction: -1, seconds: SKIP_SECONDS })),
    ).toBeVisible()
    await expectNear({ page, seconds: start + 2 * SKIP_SECONDS })
  })

  test('play and pause with Space, and change the volume, the mute and the speed', async ({
    page,
  }) => {
    await playEpisode({ page, number: 1 })
    await page.keyboard.press(KEYS.space)
    await expect.poll(() => isPaused({ page })).toBe(true)
    // Space plays or pauses by what the player has heard of the picture, which its bar shows.
    await expect(await control({ page, name: PLAYER_COPY.play })).toBeVisible()
    await page.keyboard.press(KEYS.space)
    await expect.poll(() => isPaused({ page })).toBe(false)
    await expect(await control({ page, name: PLAYER_COPY.pause })).toBeVisible()

    const before = await soundOf({ page })
    expect(before.isMuted).toBe(false)
    await page.keyboard.press(KEYS.quieter)
    await expect
      .poll(async () => (await soundOf({ page })).volume)
      .toBeCloseTo(before.volume - VOLUME_STEP)
    await page.keyboard.press(KEYS.louder)
    await expect.poll(async () => (await soundOf({ page })).volume).toBeCloseTo(before.volume)

    await page.keyboard.press(KEYS.mute)
    await expect.poll(async () => (await soundOf({ page })).isMuted).toBe(true)
    await page.keyboard.press(KEYS.mute)
    await expect.poll(async () => (await soundOf({ page })).isMuted).toBe(false)

    const faster = stepSpeed({ current: before.rate, direction: 1 })
    expect(faster).toBeGreaterThan(before.rate)
    await page.keyboard.press(KEYS.faster)
    await expect.poll(async () => (await soundOf({ page })).rate).toBe(faster)
    // The player steps from the speed it has heard the picture take, which its menu shows once it has.
    const menu = await openMenu({ page, menu: PLAYER_MENUS.playback })
    await expect(
      switchChoice({ menu, group: PLAYER_COPY.speed, choice: PLAYER_COPY.rate(faster) }),
    ).toBeChecked()
    await closeMenu({ page })
    await page.keyboard.press(KEYS.slower)
    await expect.poll(async () => (await soundOf({ page })).rate).toBe(before.rate)
    await expectAdvancing({ page })
  })

  test('turn the subtitles on and off with c', async ({ page }) => {
    await playEpisode({ page, number: 2 })
    const english = page.getByText(cues.english, { exact: true })
    await expect(english).toHaveCount(0)

    // With no language picked before, c turns on the file's first track.
    await page.keyboard.press(KEYS.subtitles)
    await expect(english).toBeVisible()
    await page.keyboard.press(KEYS.subtitles)
    await expect(english).toHaveCount(0)
    await expect(page.getByText(cues.spanish, { exact: true })).toHaveCount(0)
  })

  test('list themselves on ?, and Escape closes what is open before it leaves', async ({
    page,
  }) => {
    await playEpisode({ page, number: 1 })
    await page.keyboard.press(KEYS.shortcuts)
    const dialog = page.getByRole('dialog')
    // A browser has no video info overlay, so its list leaves that key out.
    await expect(dialog.getByRole('definition')).toHaveText(
      shortcutRows({ canShowStats: false }).map(({ action }) => action),
    )

    // With the list open the other keys only wait: the picture plays on.
    await page.keyboard.press(PLAY_PAUSE_KEY)
    await page.waitForTimeout(HOLD_MS)
    expect(await isPaused({ page })).toBe(false)
    await page.keyboard.press(ESCAPE_KEY)
    await expect(dialog).toHaveCount(0)
    await page.keyboard.press(KEYS.shortcuts)
    await expect(dialog).toBeVisible()
    await page.keyboard.press(KEYS.shortcuts)
    await expect(dialog).toHaveCount(0)

    await openMenu({ page, menu: PLAYER_MENUS.queue })
    await page.keyboard.press(ESCAPE_KEY)
    await expect(dialog).toHaveCount(0)
    await expectAdvancing({ page })

    // Nothing is open now, so Escape leaves for the season the episode was played from.
    await page.keyboard.press(ESCAPE_KEY)
    await expect(page.getByRole('heading', { level: 1, name: seasonLabel(1) })).toBeVisible()
    await expect(page.locator('video')).toHaveCount(0)
  })
})
