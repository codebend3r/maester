import { expect, test } from '@playwright/test'
import { heading } from '@/e2e/harness'
import { WEB_COPY } from '@/e2e/webCopy'
import { openSettings, openSettingsSection, settingsSection } from '@/e2e/webPages'
import { webSession } from '@/e2e/webSession'

const { sections: SECTIONS } = WEB_COPY

// The web's Settings page in the app's window, with the settings only Raven has.
test.describe.serial('Settings in Raven', () => {
  const session = webSession()

  test.beforeAll(session.start)
  test.afterAll(session.stop)

  test('opens on Account and switches sections', async () => {
    const { page } = session.running()
    await openSettings({ page })
    await expect(settingsSection({ page, name: SECTIONS.account })).toHaveAttribute(
      'aria-current',
      'page',
    )

    const autoplay = page.getByRole('switch', { name: WEB_COPY.autoplay, exact: true })
    await openSettingsSection({ page, name: SECTIONS.playback })
    await expect(autoplay).toBeVisible()

    await openSettingsSection({ page, name: SECTIONS.subtitles })
    await expect(page.getByRole('group', { name: WEB_COPY.subtitleSize })).toBeVisible()
    await expect(autoplay).toHaveCount(0)
  })

  test('adds the sound output, the downloads and the release check', async () => {
    const { page } = session.running()
    const group = (name: string) => page.getByRole('region', { name, exact: true })
    await openSettingsSection({ page, name: SECTIONS.audio })
    await expect(group(WEB_COPY.soundOutput)).toBeVisible()
    await expect(group(WEB_COPY.musicGroup)).toBeVisible()
    await openSettingsSection({ page, name: SECTIONS.downloads })
    await expect(group(WEB_COPY.storage)).toBeVisible()
    await openSettingsSection({ page, name: SECTIONS.about })
    await expect(
      group(WEB_COPY.about).getByRole('switch', { name: WEB_COPY.checkDaily }),
    ).toBeVisible()
  })

  test('keeps a playback and a subtitle preference across a relaunch', async () => {
    const before = session.running().page
    await openSettingsSection({ page: before, name: SECTIONS.playback })
    const autoplayBefore = before.getByRole('switch', { name: WEB_COPY.autoplay, exact: true })
    await expect(autoplayBefore).toBeChecked()
    await autoplayBefore.setChecked(false)
    await openSettingsSection({ page: before, name: SECTIONS.subtitles })
    const sizesBefore = before.getByRole('group', { name: WEB_COPY.subtitleSize })
    await expect(
      sizesBefore.getByRole('radio', { name: WEB_COPY.subtitleSizes.medium, exact: true }),
    ).toBeChecked()
    await sizesBefore
      .getByRole('radio', { name: WEB_COPY.subtitleSizes.large, exact: true })
      .check()

    await session.relaunch()
    const { page } = session.running()
    await expect(heading({ page, name: WEB_COPY.home })).toBeVisible()
    await openSettings({ page })
    await openSettingsSection({ page, name: SECTIONS.playback })
    await expect(
      page.getByRole('switch', { name: WEB_COPY.autoplay, exact: true }),
    ).not.toBeChecked()
    await openSettingsSection({ page, name: SECTIONS.subtitles })
    await expect(
      page
        .getByRole('group', { name: WEB_COPY.subtitleSize })
        .getByRole('radio', { name: WEB_COPY.subtitleSizes.large, exact: true }),
    ).toBeChecked()
  })
})
