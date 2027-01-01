import { expect, test } from '@playwright/test'
import { SETTINGS_NAV_COPY, SETTINGS_SECTIONS, SETTING_ROWS } from '@raven/ui/headless'
import { APP_PATHS } from '@/lib/appPaths'
import { COMMON_COPY } from '@/lib/copy'
import { openFromManage, openSettingsSection, settingsSection } from '@/e2e/shell'

test.describe('Settings', () => {
  test('opens on its first section, switches sections, and keeps the one open across a reload', async ({
    page,
  }) => {
    await page.goto('/')
    await openFromManage({ page, name: COMMON_COPY.settings })
    await expect(page.getByRole('heading', { level: 1, name: COMMON_COPY.settings })).toBeVisible()
    await expect(settingsSection({ page, section: SETTINGS_SECTIONS.account })).toHaveAttribute(
      'aria-current',
      'page',
    )

    const autoplay = page.getByRole('switch', { name: SETTING_ROWS.upNext.autoplay })
    await openSettingsSection({ page, section: SETTINGS_SECTIONS.playback })
    await expect(autoplay).toBeVisible()

    await openSettingsSection({ page, section: SETTINGS_SECTIONS.requests })
    await expect(page.getByRole('region', { name: SETTING_ROWS.requests.heading })).toBeVisible()
    await expect(autoplay).toHaveCount(0)

    await openSettingsSection({ page, section: SETTINGS_SECTIONS.servers })
    await expect(page.getByRole('region', { name: SETTING_ROWS.servers.heading })).toBeVisible()
    await page.reload()
    await expect(settingsSection({ page, section: SETTINGS_SECTIONS.servers })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  test('shows the list or one section where there is no room for both', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 })
    await page.goto(APP_PATHS.settings)
    const playback = settingsSection({ page, section: SETTINGS_SECTIONS.playback })
    await playback.click()
    await expect(playback).toBeHidden()
    const heading = page.getByRole('heading', {
      level: 2,
      name: SETTINGS_NAV_COPY.sections[SETTINGS_SECTIONS.playback],
    })
    await expect(heading).toBeFocused()

    await page.goBack()
    await expect(playback).toBeVisible()
    await expect(heading).toBeHidden()
  })

  test("keeps this browser's autoplay choice across a reload, and puts it back", async ({
    page,
  }) => {
    await page.goto('/')
    await openFromManage({ page, name: COMMON_COPY.settings })
    await openSettingsSection({ page, section: SETTINGS_SECTIONS.playback })
    const autoplay = page.getByRole('switch', { name: SETTING_ROWS.upNext.autoplay })
    const wasOn = await autoplay.isChecked()

    await autoplay.setChecked(!wasOn)
    await page.reload()
    await expect(autoplay).toBeChecked({ checked: !wasOn })

    await autoplay.setChecked(wasOn)
    await expect(autoplay).toBeChecked({ checked: wasOn })
  })
})
