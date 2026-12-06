import { expect } from '@playwright/test'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { HOME_COPY } from '@/pages/HomePage/copy'
import { expectPlaying, settle, test } from '@/e2e/playerView'
import { shelfOnHome } from '@/e2e/shell'

const { movie, show } = FIXTURE_SERVER

test.describe('Home', () => {
  test('opens on the hero over a shelf for each library, none pinned', async ({ page }) => {
    await page.goto('/')
    const hero = page.getByRole('region', { name: HOME_COPY.featured })
    await expect(hero.getByText(HOME_COPY.featuredIn(movie.library))).toBeVisible()
    await expect(hero.getByRole('heading', { name: movie.title })).toBeVisible()

    const films = await shelfOnHome({ page, library: movie.library })
    await expect(films.getByRole('link', { name: movie.title, exact: true })).toBeVisible()
    const series = await shelfOnHome({ page, library: show.library })
    await expect(series.getByRole('link', { name: show.title, exact: true })).toBeVisible()
  })

  test('steps the hero on to the next featured title and opens its page', async ({ page }) => {
    await page.goto('/')
    const hero = page.getByRole('region', { name: HOME_COPY.featured })
    await hero.getByRole('button', { name: HOME_COPY.next }).click()
    await expect(hero.getByText(HOME_COPY.featuredIn(show.library))).toBeVisible()
    await expect(hero.getByRole('heading', { name: show.title })).toBeVisible()

    await hero.getByRole('link', { name: HOME_COPY.details }).click()
    await expect(page.getByRole('heading', { level: 1, name: show.title })).toBeVisible()
  })

  test("plays the hero's title from its Play", async ({ page }) => {
    await page.goto('/')
    const hero = page.getByRole('region', { name: HOME_COPY.featured })
    await expect(hero.getByRole('heading', { name: movie.title })).toBeVisible()
    await hero.getByRole('link', { name: HOME_COPY.playTitle(movie.title), exact: true }).click()
    await settle({ page })
    await expectPlaying({ page, title: movie.title })
  })
})
