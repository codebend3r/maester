import { type Page, expect } from '@playwright/test'
import { STUDIOS_COPY, STUDIO_SORT_FIELDS } from '@raven/core'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { APP_SHELL_COPY } from '@/components/AppShell/copy'
import { LIBRARY_COPY } from '@/pages/LibraryPage/copy'
import { expectPlaying, test } from '@/e2e/playerView'
import { openFromShelf, openLibraryFromHome } from '@/e2e/shell'

const { movie, show } = FIXTURE_SERVER

type StudioProps = { page: Page; name: string }

// A studio's tile on the wall, whose name goes on to say what it holds.
const tileOf = ({ page, name }: StudioProps) =>
  page.getByRole('region', { name: STUDIOS_COPY.title }).getByRole('link', {
    name: new RegExp(`^${name}`, 'u'),
  })

const studioPage = ({ page, name }: StudioProps) => page.getByRole('heading', { level: 1, name })

type PageProps = { page: Page }

// Opens the wall from the side menu, as a viewer would.
const openStudios = async ({ page }: PageProps) => {
  await page.goto('/')
  await page
    .getByRole('navigation', { name: APP_SHELL_COPY.main })
    .getByRole('link', { name: STUDIOS_COPY.title, exact: true })
    .click()
  await expect(studioPage({ page, name: STUDIOS_COPY.title })).toBeVisible()
}

test.describe('Studios', () => {
  test('is searched and put in order by name, either way', async ({ page }) => {
    await openStudios({ page })
    const tiles = page.getByRole('region', { name: STUDIOS_COPY.title }).getByRole('listitem')
    await page
      .getByRole('combobox', { name: STUDIOS_COPY.sort })
      .selectOption(STUDIO_SORT_FIELDS.name)
    await expect(tiles.first()).toContainText(show.studio)
    await page.getByRole('button', { name: STUDIOS_COPY.directions.name.ascending }).click()
    await expect(tiles.last()).toContainText(show.studio)

    const search = page.getByRole('searchbox', { name: STUDIOS_COPY.search })
    await search.fill(show.studio)
    await expect(tiles).toHaveCount(1)
    await search.fill('Nowhere')
    await expect(page.getByText(STUDIOS_COPY.noMatch('Nowhere'))).toBeVisible()
    await page.getByRole('button', { name: STUDIOS_COPY.clearSearch }).click()
    await expect(tileOf({ page, name: movie.studio })).toBeVisible()
  })

  test('goes into a studio, on to the next by arrow key, and back out', async ({ page }) => {
    await openStudios({ page })
    await tileOf({ page, name: show.studio }).click()
    await expect(studioPage({ page, name: show.studio })).toBeVisible()
    await expect(page.getByRole('link', { name: show.title, exact: true })).toBeVisible()
    await expect(page.getByRole('navigation', { name: APP_SHELL_COPY.main })).toHaveCount(0)

    await page.keyboard.press('ArrowRight')
    await expect(studioPage({ page, name: movie.studio })).toBeVisible()
    await expect(page.getByRole('link', { name: movie.title, exact: true })).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(studioPage({ page, name: STUDIOS_COPY.title })).toBeVisible()
    await tileOf({ page, name: movie.studio }).click()
    await page.getByRole('button', { name: STUDIOS_COPY.allStudios, exact: true }).click()
    await expect(studioPage({ page, name: STUDIOS_COPY.title })).toBeVisible()
    await tileOf({ page, name: movie.studio }).click()
    await page.getByRole('button', { name: STUDIOS_COPY.close, exact: true }).click()
    await expect(page).toHaveURL('/')
  })

  test('plays something of a studio', async ({ page }) => {
    await openStudios({ page })
    await tileOf({ page, name: movie.studio }).click()
    await page.getByRole('button', { name: STUDIOS_COPY.playSomething, exact: true }).click()
    await expectPlaying({ page, title: movie.title })
  })

  test("leads from a title to its studio, and from the studio's title back to it", async ({
    page,
  }) => {
    await openFromShelf({ page, library: movie.library, title: movie.title })
    await page.getByRole('link', { name: STUDIOS_COPY.moreFromStudio(movie.studio) }).click()
    await expect(studioPage({ page, name: movie.studio })).toBeVisible()
    await page.getByRole('link', { name: movie.title, exact: true }).click()
    await page.getByRole('button', { name: STUDIOS_COPY.backToStudio(movie.studio) }).click()
    await expect(studioPage({ page, name: movie.studio })).toBeVisible()
  })

  test("shows a library's own studios on its Studios tab", async ({ page }) => {
    await openLibraryFromHome({ page, name: show.library })
    await page
      .getByRole('navigation', { name: LIBRARY_COPY.sections })
      .getByRole('link', { name: STUDIOS_COPY.title })
      .click()
    const opens = (name: string) => page.getByRole('link', { name: new RegExp(`^${name}`, 'u') })
    await expect(opens(show.studio)).toBeVisible()
    await expect(opens(movie.studio)).toHaveCount(0)
    await opens(show.studio).click()
    await expect(page.getByRole('link', { name: show.title, exact: true })).toBeVisible()
  })
})
