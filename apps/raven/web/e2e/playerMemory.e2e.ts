import { expect } from '@playwright/test'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import {
  LANGUAGES,
  PLAYER_COPY,
  PLAYER_MENUS,
  closeMenu,
  expectAdvancing,
  openMenu,
  playEpisode,
  playFilm,
  test,
} from '@/e2e/playerView'

const { cues } = FIXTURE_SERVER.show

test.describe("The player's memory of a track pick", () => {
  test('shows the subtitles picked last time on the next play, unasked', async ({ page }) => {
    await playEpisode({ page, number: 2 })
    const spanish = page.getByText(cues.spanish, { exact: true })
    const menu = await openMenu({ page, menu: PLAYER_MENUS.subtitles })
    await expect(menu.getByRole('radio', { name: PLAYER_COPY.off })).toBeChecked()
    await menu.getByRole('radio', { name: LANGUAGES.spanish }).check()
    await expect(spanish).toBeVisible()
    await closeMenu({ page })

    // Played again from its page, with no menu opened: the pick is the browser's, not the play's.
    await playEpisode({ page, number: 2 })
    await expect(spanish).toBeVisible()
    await expect(page.getByText(cues.english, { exact: true })).toHaveCount(0)
    const again = await openMenu({ page, menu: PLAYER_MENUS.subtitles })
    await expect(again.getByRole('radio', { name: LANGUAGES.spanish })).toBeChecked()
  })

  test('plays the next video in the audio language picked on the last', async ({ page }) => {
    test.setTimeout(90_000)
    await playFilm({ page })
    const menu = await openMenu({ page, menu: PLAYER_MENUS.audio })
    await expect(menu.getByRole('radio', { name: LANGUAGES.english })).toBeChecked()
    await menu.getByRole('radio', { name: LANGUAGES.japanese }).check()
    await expect(menu.getByRole('radio', { name: LANGUAGES.japanese })).toBeChecked()
    await closeMenu({ page })
    await expectAdvancing({ page })

    // The first episode's file has the same two languages, English its default.
    await playEpisode({ page, number: 1 })
    await expect(
      page.getByRole('button', {
        name: new RegExp(`^${PLAYER_MENUS.audio}: ${LANGUAGES.japanese}`, 'u'),
      }),
    ).toBeVisible()
    const next = await openMenu({ page, menu: PLAYER_MENUS.audio })
    await expect(next.getByRole('radio', { name: LANGUAGES.japanese })).toBeChecked()
    await closeMenu({ page })
    await expectAdvancing({ page })
  })
})
