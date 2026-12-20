import { expect, test } from '@playwright/test'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { PLAYABLE_ITEM_VIEW_COPY } from '@/components/PlayableItemView/copy'
import { UNDER_WAY_COPY } from '@/lib/underWay'
import { WATCHED_VALUES } from '@raven/ui/headless'
import { COMMON_COPY } from '@/lib/copy'
import { HOME_COPY } from '@/pages/HomePage/copy'
import { playFilmPartWay } from '@/e2e/playerView'
import { markWatchedAndBack } from '@/e2e/shell'

const { movie } = FIXTURE_SERVER

test.describe('The player', () => {
  test('plays a film from its page, and the page and Home offer to resume it', async ({ page }) => {
    test.setTimeout(90_000)
    // The film is an MKV, which Chrome plays through the server's remux; it starts by itself.
    await playFilmPartWay({ page })

    await page.goBack()
    await expect(page.getByRole('heading', { level: 1, name: movie.title })).toBeVisible()
    const resume = page.getByRole('link', {
      name: new RegExp(`^${PLAYABLE_ITEM_VIEW_COPY.resumeFrom('')}`, 'u'),
    })
    await expect(resume).toBeVisible()
    // Under way: Watched says how far, and how much is left stands beside the actions.
    const watched = page.getByRole('button', { name: COMMON_COPY.watched, exact: true })
    await expect(watched).toHaveAttribute('aria-pressed', 'mixed')
    await expect(watched).toHaveText(/^\d+%$/u)
    const left = page.getByText(new RegExp(`${UNDER_WAY_COPY.timeLeft('')}$`, 'u'))
    await expect(left).toBeVisible()

    await page.goto('/')
    const continueWatching = page.getByRole('region', { name: HOME_COPY.continueWatching })
    await expect(continueWatching.getByRole('link', { name: movie.title }).first()).toBeVisible()

    await page.goBack()
    await markWatchedAndBack({ page })
    await expect(page.getByRole('link', { name: COMMON_COPY.play, exact: true })).toBeVisible()
    await expect(left).toBeHidden()
    await expect(watched).toHaveText(WATCHED_VALUES.single.unwatched)
  })
})
