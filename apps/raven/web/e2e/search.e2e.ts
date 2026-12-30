import { expect, test } from '@playwright/test'
import { PEOPLE_SEARCH_COPY } from '@raven/core'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { SITE_SEARCH_COPY } from '@/components/SiteSearch/copy'
import { LIBRARY_COPY } from '@/pages/LibraryPage/copy'
import { HOME_COPY } from '@/pages/HomePage/copy'
import { openLibraryFromHome } from '@/e2e/shell'

const { movie, show, people } = FIXTURE_SERVER

// A word no fixture title holds.
const NO_TITLE = 'quokka'

test.describe('Search', () => {
  test('searches every library from Home and keeps the search in the address', async ({ page }) => {
    await page.goto('/')
    const query = show.title.split(' ')[0] ?? show.title
    await page.getByRole('combobox', { name: SITE_SEARCH_COPY.searchEveryLibrary }).fill(query)
    await page.keyboard.press('Enter')

    const results = page.getByRole('region', { name: HOME_COPY.searchResultsFor(query) })
    await expect(results.getByRole('link', { name: show.title, exact: true })).toBeVisible()
    await expect(results.getByRole('link', { name: movie.title, exact: true })).toHaveCount(0)
    await expect(page).toHaveURL(new RegExp(`\\?q=${query}$`, 'u'))
  })

  test('finds a movie by who acts in it and by who directs it', async ({ page }) => {
    await page.goto(`/?q=${people.actor}`)
    const { shelves, title } = PEOPLE_SEARCH_COPY
    const starring = page.getByRole('region', { name: shelves.acting(people.actor) })
    await expect(starring.getByRole('link', { name: movie.title })).toBeVisible()

    await page.goto(`/?q=${people.director}`)
    const directed = page.getByRole('region', { name: shelves.directing(people.director) })
    await expect(directed.getByRole('link', { name: movie.title })).toBeVisible()

    await page
      .getByRole('region', { name: title })
      .getByRole('link', { name: people.director })
      .click()
    await expect(page.getByRole('heading', { name: people.director, level: 1 })).toBeVisible()
  })

  test('suggests a person as their name is typed', async ({ page }) => {
    await page.goto('/')
    await page
      .getByRole('combobox', { name: SITE_SEARCH_COPY.searchEveryLibrary })
      .fill(people.actor)
    const suggested = page.getByRole('group', { name: PEOPLE_SEARCH_COPY.title })
    await suggested.getByRole('option', { name: people.actor }).click()
    await expect(page.getByRole('heading', { name: people.actor, level: 1 })).toBeVisible()
  })

  test('says so when nothing matches', async ({ page }) => {
    await page.goto(`/?q=${NO_TITLE}`)
    await expect(page.getByText(HOME_COPY.noMatches(NO_TITLE))).toBeVisible()
  })

  test('searches one library from its own box', async ({ page }) => {
    await openLibraryFromHome({ page, name: movie.library })
    const box = page.getByRole('searchbox', { name: LIBRARY_COPY.searchLibrary(movie.library) })
    await box.fill(movie.title)
    await expect(page.getByRole('link', { name: movie.title, exact: true })).toBeVisible()
    await box.fill(NO_TITLE)
    await expect(page.getByRole('link', { name: movie.title, exact: true })).toHaveCount(0)
  })
})
