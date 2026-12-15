import { expect, test } from '@playwright/test'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { SEASON_GRID_COPY } from '@/components/SeasonGrid/copy'
import { PLAYABLE_ITEM_VIEW_COPY } from '@/components/PlayableItemView/copy'
import { USER_RATING_COPY } from '@/components/UserRating/copy'
import { WATCHED_VALUES } from '@raven/ui/headless'
import { BINGE_COPY } from '@/lib/binge'
import { COMMON_COPY } from '@/lib/copy'
import { SEASON_COPY } from '@/pages/SeasonPage/copy'
import { openFromShelf } from '@/e2e/shell'

const { movie, show } = FIXTURE_SERVER
const [firstEpisode, secondEpisode] = show.episodes

// A mark to give the film, and a tablet held upright: the narrowest screen that is not a phone's layout.
const RATING = 80
const TABLET_UPRIGHT = { width: 768, height: 1024 } as const

test.describe("A title's page", () => {
  test("shows a film's file and marks it watched, then not", async ({ page }) => {
    await openFromShelf({ page, library: movie.library, title: movie.title })
    await expect(page.getByRole('heading', { name: COMMON_COPY.file })).toBeVisible()
    const watched = page.getByRole('button', { name: COMMON_COPY.watched, exact: true })
    await expect(watched).toHaveText(WATCHED_VALUES.single.unwatched)
    await watched.click()
    await expect(watched).toHaveAttribute('aria-pressed', 'true')
    await expect(watched).toHaveText(WATCHED_VALUES.single.watched)
    await watched.click()
    await expect(watched).toHaveAttribute('aria-pressed', 'false')
    await expect(watched).toHaveText(WATCHED_VALUES.single.unwatched)
  })

  test("gives a film the viewer's own rating and takes it back", async ({ page }) => {
    await openFromShelf({ page, library: movie.library, title: movie.title })
    const unrated = page.getByRole('button', { name: USER_RATING_COPY.rate, exact: true })
    await unrated.click()
    const dialog = page.getByRole('dialog', { name: USER_RATING_COPY.title(movie.title) })
    await dialog.getByRole('spinbutton', { name: USER_RATING_COPY.score }).fill(String(RATING))
    await dialog.getByRole('button', { name: USER_RATING_COPY.save }).click()
    const rated = page.getByRole('button', { name: USER_RATING_COPY.rated(RATING), exact: true })
    await expect(rated).toHaveText(String(RATING))

    await rated.click()
    await dialog.getByRole('button', { name: USER_RATING_COPY.remove }).click()
    await expect(unrated).toBeVisible()
  })

  test('keeps the picture beside the title on a tablet held upright, nothing scrolling sideways', async ({
    page,
  }) => {
    await openFromShelf({ page, library: movie.library, title: movie.title })
    await page.setViewportSize(TABLET_UPRIGHT)
    const title = await page.getByRole('heading', { level: 1, name: movie.title }).boundingBox()
    const picture = await page
      .getByRole('link', { name: PLAYABLE_ITEM_VIEW_COPY.playTitle(movie.title) })
      .boundingBox()
    expect(picture && title && picture.x + picture.width <= title.x).toBe(true)
    expect(picture && title && title.y < picture.y + picture.height).toBe(true)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBe(0)
  })

  test('goes from a series to its season, an episode and the episode after it', async ({
    page,
  }) => {
    await openFromShelf({ page, library: show.library, title: show.title })
    await expect(page.getByRole('button', { name: COMMON_COPY.watched, exact: true })).toHaveText(
      WATCHED_VALUES.group.unwatched,
    )
    const binging = page.getByRole('button', { name: BINGE_COPY.binging, exact: true })
    await expect(binging).toHaveText(BINGE_COPY.off)
    await binging.click()
    await expect(binging).toHaveText(BINGE_COPY.on)
    await binging.click()
    await expect(binging).toHaveText(BINGE_COPY.off)

    await page
      .getByRole('link', { name: new RegExp(`^${SEASON_GRID_COPY.season(1)}`, 'u') })
      .click()
    await expect(
      page.getByRole('heading', { level: 1, name: SEASON_GRID_COPY.season(1) }),
    ).toBeVisible()
    const episodes = page.getByRole('region', { name: SEASON_COPY.episodes })
    await expect(episodes.getByRole('link', { name: secondEpisode, exact: true })).toBeVisible()

    await episodes.getByRole('link', { name: firstEpisode, exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: firstEpisode })).toBeVisible()

    await page
      .getByRole('navigation', { name: PLAYABLE_ITEM_VIEW_COPY.neighbours })
      .getByRole('link', {
        name: PLAYABLE_ITEM_VIEW_COPY.neighbourLabel({
          direction: PLAYABLE_ITEM_VIEW_COPY.next,
          title: secondEpisode,
        }),
      })
      .click()
    await expect(page.getByRole('heading', { level: 1, name: secondEpisode })).toBeVisible()
  })
})
