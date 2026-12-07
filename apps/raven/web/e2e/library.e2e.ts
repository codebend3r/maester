import { expect, test } from '@playwright/test'
import { SORT_FIELD_LABELS } from '@raven/core'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { LIBRARY_TOOLBAR_COPY } from '@/components/LibraryToolbar/copy'
import { COMMON_COPY } from '@/lib/copy'
import { LIBRARY_COPY } from '@/pages/LibraryPage/copy'
import { LIBRARY_SECTIONS, SECTIONS } from '@/pages/LibraryPage/librarySections'
import { openLibraryFromHome } from '@/e2e/shell'

const { movie, show } = FIXTURE_SERVER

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
})
