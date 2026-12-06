import { expect, test } from '@playwright/test'
import {
  HOME_SEARCH_PARAM,
  MEDIA_SORTS,
  PAGE_ORIGIN,
  ROUTES,
  SORT_FIELD_LABELS,
  isLibraryViewChange,
} from '@raven/core'
import { byId } from '@/e2e/fixtureHttp'
import { FIXTURE_LIBRARIES, FIXTURE_ITEMS, FIXTURE_TITLES } from '@/e2e/fixtureLibrary'
import { bodiesSentTo } from '@/e2e/fixtureRequests'
import { heading } from '@/e2e/harness'
import { WEB_COPY } from '@/e2e/webCopy'
import { openFromShelf, openLibraryFromHome, openSeason } from '@/e2e/webPages'
import { webSession } from '@/e2e/webSession'

// Either film's card link, which carries the film's bare title; its Play link does not.
const FILM_LINKS = new RegExp(`^(${FIXTURE_TITLES.first}|${FIXTURE_TITLES.second})$`, 'u')
// A word the show's title holds and no film's does, and one no title holds.
const SEARCHES = { show: 'Show', nothing: 'quokka' } as const
// An address no route of the app answers.
const NOWHERE = '/nowhere/at/all'
const VIEW_PATH = byId(ROUTES.setLibraryView.path)(FIXTURE_ITEMS.library)

// The web's library, title, search and not-found pages, in the app's window.
test.describe.serial('browsing the library in Raven', () => {
  const session = webSession()

  test.beforeAll(session.start)
  test.afterAll(session.stop)

  test('opens a library from its shelf on Home, on its grid', async () => {
    const { page } = session.running()
    await openLibraryFromHome({ page, name: FIXTURE_LIBRARIES.movies })

    const all = page.getByRole('region', { name: WEB_COPY.allSection, exact: true })
    await page.getByRole('button', { name: WEB_COPY.viewMenu, exact: true }).click()
    await expect(
      page
        .getByRole('menu', { name: WEB_COPY.viewMenu })
        .getByRole('menuitemradio', { name: WEB_COPY.grid, exact: true }),
    ).toHaveAttribute('aria-checked', 'true')
    await page.keyboard.press('Escape')
    await expect(all.getByRole('link', { name: FILM_LINKS })).toHaveText([
      FIXTURE_TITLES.first,
      FIXTURE_TITLES.second,
    ])
  })

  test('sorts a library by title either way, and reopens it on the sort it was left in', async () => {
    const { page } = session.running()
    const fixture = session.server()
    const all = page.getByRole('region', { name: WEB_COPY.allSection, exact: true })
    // The library's tools sit over its tabs' lists, in the page's search landmark.
    const tools = page
      .getByRole('search')
      .filter({ has: page.getByRole('combobox', { name: WEB_COPY.sort }) })
    const sort = tools.getByRole('combobox', { name: WEB_COPY.sort })
    const films = all.getByRole('link', { name: FILM_LINKS })

    await sort.selectOption({ label: SORT_FIELD_LABELS.title })
    await expect(sort.locator('option:checked')).toHaveText(SORT_FIELD_LABELS.title)
    await expect(films).toHaveText([FIXTURE_TITLES.first, FIXTURE_TITLES.second])

    await tools.getByRole('button', { name: WEB_COPY.orderAscending, exact: true }).click()
    await expect(
      tools.getByRole('button', { name: WEB_COPY.orderDescending, exact: true }),
    ).toBeVisible()
    await expect(films).toHaveText([FIXTURE_TITLES.second, FIXTURE_TITLES.first])

    // The server is told each sort, so every device opens the library the same way.
    const kept = bodiesSentTo({
      requests: fixture.requests,
      method: ROUTES.setLibraryView.method,
      path: VIEW_PATH,
      guard: isLibraryViewChange,
    }).map((change) => change.sort)
    expect(kept).toEqual([MEDIA_SORTS.title, MEDIA_SORTS.titleDesc])
    await expect(all.getByRole('alert')).toHaveCount(0)

    await openLibraryFromHome({ page, name: FIXTURE_LIBRARIES.movies })
    await expect(sort.locator('option:checked')).toHaveText(SORT_FIELD_LABELS.title)
    await expect(films).toHaveText([FIXTURE_TITLES.second, FIXTURE_TITLES.first])
  })

  test('offers a shows library no sort by file size', async () => {
    const { page } = session.running()
    await openLibraryFromHome({ page, name: FIXTURE_LIBRARIES.shows })
    const sort = page.getByRole('combobox', { name: WEB_COPY.sort })
    await expect(sort.getByRole('option', { name: SORT_FIELD_LABELS.added })).toHaveCount(1)
    await expect(sort.getByRole('option', { name: SORT_FIELD_LABELS.size })).toHaveCount(0)
    await expect(page.getByRole('link', { name: FIXTURE_TITLES.show, exact: true })).toBeVisible()
  })

  test('goes from a show to its season, an episode and the episode after it', async () => {
    const { page } = session.running()
    await openFromShelf({ page, library: FIXTURE_LIBRARIES.shows, title: FIXTURE_TITLES.show })

    await openSeason({ page })
    await expect(heading({ page, name: FIXTURE_TITLES.season })).toBeVisible()
    const episodes = page.getByRole('region', { name: WEB_COPY.episodes })
    await expect(
      episodes.getByRole('link', { name: FIXTURE_TITLES.secondEpisode, exact: true }),
    ).toBeVisible()

    await episodes.getByRole('link', { name: FIXTURE_TITLES.firstEpisode, exact: true }).click()
    await expect(heading({ page, name: FIXTURE_TITLES.firstEpisode })).toBeVisible()

    await page
      .getByRole('navigation', { name: WEB_COPY.neighbours })
      .getByRole('link', { name: WEB_COPY.nextEpisode(FIXTURE_TITLES.secondEpisode) })
      .click()
    await expect(heading({ page, name: FIXTURE_TITLES.secondEpisode })).toBeVisible()
  })

  test('searches every library from the box on any page and keeps the search in the address', async () => {
    const { page } = session.running()
    await page.getByRole('combobox', { name: WEB_COPY.searchEveryLibrary }).fill(SEARCHES.show)
    await page.keyboard.press('Enter')

    const results = page.getByRole('region', {
      name: WEB_COPY.searchResultsFor(SEARCHES.show),
    })
    await expect(
      results.getByRole('link', { name: FIXTURE_TITLES.show, exact: true }),
    ).toBeVisible()
    await expect(
      results.getByRole('link', { name: FIXTURE_TITLES.first, exact: true }),
    ).toHaveCount(0)
    await expect(page).toHaveURL(`${PAGE_ORIGIN}/?${HOME_SEARCH_PARAM}=${SEARCHES.show}`)
  })

  test('says so when a search finds nothing', async () => {
    const { page } = session.running()
    await page.getByRole('combobox', { name: WEB_COPY.searchEveryLibrary }).fill(SEARCHES.nothing)
    await page.keyboard.press('Enter')
    await expect(page.getByText(WEB_COPY.noMatches(SEARCHES.nothing))).toBeVisible()
    await expect(page.getByRole('link', { name: FIXTURE_TITLES.show, exact: true })).toHaveCount(0)
  })

  test('offers the way home from an address that leads nowhere', async () => {
    const { page } = session.running()
    await page.goto(`${PAGE_ORIGIN}${NOWHERE}`)
    await expect(heading({ page, name: WEB_COPY.notFoundTitle })).toBeVisible()
    await page.getByRole('link', { name: WEB_COPY.goHome, exact: true }).click()
    await expect(heading({ page, name: WEB_COPY.home })).toBeVisible()
    expect(page.url()).toBe(`${PAGE_ORIGIN}/`)
  })
})
