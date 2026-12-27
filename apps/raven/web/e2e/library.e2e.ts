import { expect, type Page } from '@playwright/test'
import { SORT_FIELD_LABELS } from '@raven/core'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { LIBRARY_TOOLBAR_COPY } from '@/components/LibraryToolbar/copy'
import { COMMON_COPY } from '@/lib/copy'
import { LIBRARY_COPY } from '@/pages/LibraryPage/copy'
import { LIBRARY_SECTIONS, SECTIONS } from '@/pages/LibraryPage/librarySections'
import { playFilmPartWay, test } from '@/e2e/playerView'
import { libraryOnLibraries, openLibraries, openLibraryFromHome } from '@/e2e/shell'

const { album, movie, show } = FIXTURE_SERVER
const { sectionLabels } = LIBRARY_COPY

type TabProps = { page: Page; name: string }

// One of the open library's tabs, by its name.
const tab = ({ page, name }: TabProps) =>
  page
    .getByRole('navigation', { name: LIBRARY_COPY.sections })
    .getByRole('link', { name, exact: true })

// Opens the films' In progress tab, and answers what it lists.
const openInProgress = async ({ page }: Pick<TabProps, 'page'>) => {
  await openLibraryFromHome({ page, name: movie.library })
  await tab({ page, name: sectionLabels.inProgress }).click()
  await expect(tab({ page, name: sectionLabels.inProgress })).toHaveAttribute(
    'aria-current',
    'page',
  )
  return page.getByRole('region', { name: sectionLabels.inProgress })
}

test.describe('A library', () => {
  test("opens from its shelf on Home and sorts by the library's own fields", async ({ page }) => {
    await openLibraryFromHome({ page, name: movie.library })
    await expect(page.getByRole('link', { name: movie.title, exact: true })).toBeVisible()

    const sort = page.getByRole('combobox', { name: COMMON_COPY.sort })
    await sort.selectOption({ label: SORT_FIELD_LABELS.added })
    await expect(sort.locator('option:checked')).toHaveText(SORT_FIELD_LABELS.added)
    await expect(page.getByRole('link', { name: movie.title, exact: true })).toBeVisible()
    // Sorting a movie library by size is the movie library's alone.
    await expect(sort.getByRole('option', { name: SORT_FIELD_LABELS.size })).toHaveCount(1)
  })

  test('offers a series no sort by file size', async ({ page }) => {
    await openLibraryFromHome({ page, name: show.library })
    const sort = page.getByRole('combobox', { name: COMMON_COPY.sort })
    await expect(sort.getByRole('option', { name: SORT_FIELD_LABELS.added })).toHaveCount(1)
    await expect(sort.getByRole('option', { name: SORT_FIELD_LABELS.size })).toHaveCount(0)
  })

  test('fits a phone with nothing scrolling sideways: one picker of its tabs, its tools in menus', async ({
    page,
  }) => {
    await openLibraryFromHome({ page, name: show.library })
    await page.setViewportSize({ width: 390, height: 780 })

    const tabs = page.getByRole('navigation', { name: LIBRARY_COPY.sections })
    await expect(tabs).toBeVisible()
    await expect(tabs.getByRole('link', { name: SECTIONS.favourites.label })).toBeHidden()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBe(0)

    await page.getByRole('button', { name: LIBRARY_TOOLBAR_COPY.viewMenu }).click()
    const menu = page.getByRole('menu', { name: LIBRARY_TOOLBAR_COPY.viewMenu })
    await expect(
      menu.getByRole('menuitemradio', { name: LIBRARY_TOOLBAR_COPY.levels.shows }),
    ).toHaveAttribute('aria-checked', 'true')
    await page.keyboard.press('Escape')

    await page
      .getByRole('combobox', { name: LIBRARY_COPY.section })
      .selectOption({ value: LIBRARY_SECTIONS.favourites })
    await expect(page).toHaveURL(new RegExp(`/${LIBRARY_SECTIONS.favourites}$`, 'u'))

    await page.getByRole('button', { name: LIBRARY_COPY.manage }).click()
    await expect(
      page.getByRole('region', { name: LIBRARY_COPY.libraryTools }).getByRole('link').first(),
    ).toBeVisible()
  })

  test('keeps its rail in sight as the page scrolls, and never scrolls sideways', async ({
    page,
  }) => {
    await openLibraryFromHome({ page, name: movie.library })
    await page.setViewportSize({ width: 1280, height: 700 })
    /**
     * The fixture's one film leaves nothing to scroll, so its cards' place is made tall and too wide.
     * Not by its `style` attribute, which the page's Content Security Policy refuses.
     */
    await page.getByRole('region', { name: SECTIONS.all.label, exact: true }).evaluate((cards) => {
      cards.style.minHeight = '4000px'
      cards.style.width = '3000px'
    })

    await page.mouse.move(900, 500)
    await page.mouse.wheel(600, 2_000)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1_000)

    await expect(tab({ page, name: SECTIONS.favourites.label })).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('region', { name: LIBRARY_COPY.libraryTools })).toBeInViewport()
    await page.evaluate(() => window.scrollBy({ left: 600 }))
    expect(await page.evaluate(() => window.scrollX)).toBe(0)
  })

  test('opens a music library on its albums', async ({ page }) => {
    await openLibraries({ page })
    await libraryOnLibraries({ page, name: album.library }).click()
    await expect(page.getByRole('heading', { level: 1, name: album.library })).toBeVisible()
    await expect(tab({ page, name: sectionLabels.albums })).toHaveAttribute('aria-current', 'page')
    // A music library lists albums, so it has no All tab to open on.
    await expect(tab({ page, name: sectionLabels.all })).toHaveCount(0)
    const albums = page.getByRole('region', { name: sectionLabels.albums })
    await expect(
      albums.getByRole('link', { name: new RegExp(`^${album.title}`, 'u') }),
    ).toBeVisible()
  })

  test('lists a film left part way under In progress, and nothing before', async ({ page }) => {
    test.setTimeout(90_000)
    const before = await openInProgress({ page })
    await expect(before.getByText(LIBRARY_COPY.inProgressEmpty(movie.library))).toBeVisible()

    await playFilmPartWay({ page })

    const after = await openInProgress({ page })
    await expect(after.getByRole('link', { name: movie.title, exact: true })).toBeVisible()
    await expect(after.getByText(LIBRARY_COPY.inProgressEmpty(movie.library))).toHaveCount(0)
  })
})
