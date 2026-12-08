import { expect, test } from '@playwright/test'
import { heading } from '@/e2e/harness'
import { WEB_COPY } from '@/e2e/webCopy'
import { openSettings, settingsTab } from '@/e2e/webPages'
import { webSession } from '@/e2e/webSession'

// The web's Settings page in the app's window, with the sections only Raven has.
test.describe.serial('Settings in Raven', () => {
  const session = webSession()

  test.beforeAll(session.start)
  test.afterAll(session.stop)

  test('opens on Playback and switches tabs, by click and by arrow key', async () => {
    const { page } = session.running()
    await openSettings({ page })
    const playback = settingsTab({ page, name: WEB_COPY.tabs.playback })
    const subtitles = settingsTab({ page, name: WEB_COPY.tabs.subtitles })
    const audio = settingsTab({ page, name: WEB_COPY.tabs.audio })
    const autoplay = page.getByRole('checkbox', { name: WEB_COPY.autoplay })
    await expect(playback).toHaveAttribute('aria-selected', 'true')
    await expect(autoplay).toBeVisible()

    await subtitles.click()
    await expect(subtitles).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('group', { name: WEB_COPY.subtitleSize })).toBeVisible()
    await expect(autoplay).toHaveCount(0)

    // The arrow keys move between the tabs, choosing as they go.
    await subtitles.press('ArrowRight')
    await expect(audio).toBeFocused()
    await expect(audio).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('group', { name: WEB_COPY.musicQuality })).toBeVisible()
  })

  test("shows Raven's own sections under This app", async () => {
    const { page } = session.running()
    const thisApp = settingsTab({ page, name: WEB_COPY.tabs.thisApp })
    await thisApp.click()
    await expect(thisApp).toHaveAttribute('aria-selected', 'true')
    const panel = page.getByRole('tabpanel', { name: WEB_COPY.tabs.thisApp })
    await Promise.all(
      WEB_COPY.desktopSections.map((name) =>
        expect(panel.getByRole('region', { name, exact: true })).toBeVisible(),
      ),
    )
  })

  test('keeps a playback and a subtitle preference across a relaunch', async () => {
    const before = session.running().page
    await settingsTab({ page: before, name: WEB_COPY.tabs.playback }).click()
    const autoplayBefore = before.getByRole('checkbox', { name: WEB_COPY.autoplay })
    await expect(autoplayBefore).toBeChecked()
    await autoplayBefore.setChecked(false)
    await settingsTab({ page: before, name: WEB_COPY.tabs.subtitles }).click()
    const sizesBefore = before.getByRole('group', { name: WEB_COPY.subtitleSize })
    await expect(
      sizesBefore.getByRole('radio', { name: WEB_COPY.subtitleSizes.medium }),
    ).toBeChecked()
    await sizesBefore.getByRole('radio', { name: WEB_COPY.subtitleSizes.large }).check()

    await session.relaunch()
    const { page } = session.running()
    await expect(heading({ page, name: WEB_COPY.home })).toBeVisible()
    await openSettings({ page })
    await settingsTab({ page, name: WEB_COPY.tabs.playback }).click()
    await expect(page.getByRole('checkbox', { name: WEB_COPY.autoplay })).not.toBeChecked()
    await settingsTab({ page, name: WEB_COPY.tabs.subtitles }).click()
    await expect(
      page
        .getByRole('group', { name: WEB_COPY.subtitleSize })
        .getByRole('radio', { name: WEB_COPY.subtitleSizes.large }),
    ).toBeChecked()
  })
})
