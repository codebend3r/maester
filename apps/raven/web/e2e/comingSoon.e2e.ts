import { expect, type Locator, type Page, test } from '@playwright/test'
import {
  ITEM_TYPES,
  RATING_SOURCES,
  REQUEST_STATUSES,
  REQUESTS_COPY,
  UPCOMING_SHELVES,
} from '@raven/core'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { SETTINGS_SECTIONS, SETTING_ROWS } from '@raven/ui/headless'
import { RATING_PANEL_COPY } from '@/components/RatingPanel/copy'
import { COMMON_COPY } from '@/lib/copy'
import { APP_PATHS, comingSoonShelfPath, comingSoonTitlePath } from '@/lib/appPaths'
import { HIDE_REQUESTED_SEARCH } from '@/pages/ComingSoonPage/useHideRequested'
import { openFromBrowse, openFromManage, openSettingsSection } from '@/e2e/shell'

const { held, open, out } = FIXTURE_SERVER.upcoming
const { upcomingMore } = FIXTURE_SERVER
const MOVIES = REQUESTS_COPY.shelves[UPCOMING_SHELVES.movies]
const OPEN_PAGE = comingSoonTitlePath({ type: ITEM_TYPES.movie, tmdbId: open.tmdbId })

// Each of `out`'s scores in the panel's order, its number as its source writes it.
const SCORES = [
  { source: RATING_SOURCES.metacritic, score: String(out.scores.metacritic) },
  { source: RATING_SOURCES.letterboxd, score: (out.scores.letterboxd / 20).toFixed(1) },
  { source: RATING_SOURCES.imdb, score: (out.scores.imdb / 10).toFixed(1) },
  { source: RATING_SOURCES.tmdb, score: (out.scores.tmdb / 10).toFixed(1) },
] as const

// The narrowest phone, a phone, a tablet either way up, a laptop and a wide screen.
const WINDOW_WIDTHS = [320, 390, 768, 1024, 1440, 2560] as const

// The least a poster is drawn at, in pixels, wherever two that wide fit.
const LEAST_POSTER = 248

// The widest window that lays two posters across however narrow they are.
const PHONE_WIDTH = 390

type CardProps = { page: Page; title: string }

// A title's card on Coming soon's movie shelf.
const cardOf = ({ page, title }: CardProps): Locator =>
  page.getByRole('region', { name: MOVIES }).getByRole('listitem').filter({ hasText: title })

// The green check a requested or held title wears on its poster, which says its word to a screen reader.
const checkOn = (card: Locator): Locator =>
  card.getByText(REQUESTS_COPY.request.requested, { exact: true })

// The scores drawn inside `within`: a card's strip, or a title page's panel.
const ratingsIn = (within: Locator): Locator =>
  within.getByRole('list', { name: RATING_PANEL_COPY.ratings })

/**
 * One fixture serves the whole suite and a request can not be taken back, so these run in order:
 * `open` is requested once, here, and no other file reads Coming soon.
 */
test.describe.configure({ mode: 'serial' })

test.describe('Coming soon', () => {
  test('shows every score of a title that is out under its poster, and none for one to come', async ({
    page,
  }) => {
    await page.goto(APP_PATHS.comingSoon)
    const outCard = cardOf({ page, title: out.title })
    const strip = ratingsIn(outCard).getByRole('listitem')
    await expect(strip).toHaveCount(SCORES.length)
    await expect(strip).toContainText(
      SCORES.map(({ source, score }) =>
        RATING_PANEL_COPY.scoreSaid({ ...RATING_PANEL_COPY.sources[source], score }),
      ),
    )
    await expect(cardOf({ page, title: held.title })).toBeVisible()
    await expect(ratingsIn(cardOf({ page, title: held.title }))).toHaveCount(0)

    await outCard.getByRole('link').click()
    await expect(page.getByRole('heading', { level: 1, name: out.title })).toBeVisible()
    await expect(ratingsIn(page.locator('main')).getByRole('listitem')).toHaveCount(SCORES.length)
  })

  test('draws large posters at every width, two across a phone, and never scrolls sideways', async ({
    page,
  }) => {
    await page.goto(APP_PATHS.comingSoon)
    const cards = [held, open].map(({ title }) => cardOf({ page, title }))
    const strip = ratingsIn(cardOf({ page, title: out.title }))
    await WINDOW_WIDTHS.reduce(async (earlier, width) => {
      await earlier
      await page.setViewportSize({ width, height: 800 })
      await expect
        .poll(
          async () => {
            const [first, second] = await Promise.all(cards.map((card) => card.boundingBox()))
            const scores = await strip.boundingBox()
            const scrolled = await page.evaluate(() => document.documentElement.scrollWidth)
            if (!first || !second || !scores) return false
            const isLarge = width <= PHONE_WIDTH || first.width >= LEAST_POSTER
            const isBeside = first.y === second.y && second.x + second.width <= width
            return isLarge && isBeside && scores.width <= first.width + 1 && scrolled <= width
          },
          { message: `The posters fit a window ${width}px wide` },
        )
        .toBe(true)
    }, Promise.resolve())
  })

  test('opens a shelf on a page of its own, which reads more titles as it is scrolled', async ({
    page,
  }) => {
    // Two posters across, so the first page of titles ends far below the screen.
    await page.setViewportSize({ width: PHONE_WIDTH, height: 800 })
    await page.goto(APP_PATHS.comingSoon)
    await page.getByRole('link', { name: REQUESTS_COPY.shelfPage.open(MOVIES) }).click()
    await expect(page).toHaveURL(
      new RegExp(`${comingSoonShelfPath(UPCOMING_SHELVES.movies)}$`, 'u'),
    )
    await expect(page.getByRole('heading', { level: 1, name: MOVIES })).toBeVisible()

    const cards = page
      .locator('main')
      .getByRole('listitem')
      .filter({ has: page.getByRole('link') })
    const last = cards.filter({ hasText: `${upcomingMore.title} ${upcomingMore.count}` })
    await expect(cards.filter({ hasText: held.title })).toBeVisible()
    await expect(last).toHaveCount(0)
    await cards.last().scrollIntoViewIfNeeded()
    await expect(last).toHaveCount(1)
  })

  test('marks a title its downloader holds with a green check, and never offers to request it', async ({
    page,
  }) => {
    await page.goto('/')
    await openFromBrowse({ page, name: REQUESTS_COPY.title })
    await expect(page.getByRole('heading', { level: 1, name: REQUESTS_COPY.title })).toBeVisible()

    const heldCard = cardOf({ page, title: held.title })
    await expect(checkOn(heldCard)).toBeAttached()

    await heldCard.getByRole('link').click()
    await expect(page.getByRole('heading', { level: 1, name: held.title })).toBeVisible()
    await expect(page.getByRole('button', { name: REQUESTS_COPY.request.requested })).toBeDisabled()
    await expect(page.getByRole('button', { name: REQUESTS_COPY.request.request })).toHaveCount(0)
    const radarr = REQUESTS_COPY.everyone.downloaders[ITEM_TYPES.movie]
    await expect(page.getByText(new RegExp(`^Requested by ${radarr}`, 'u'))).toBeVisible()
  })

  test('requests a title for everyone, then greys its button out and lists it in Settings', async ({
    page,
  }) => {
    await page.goto(OPEN_PAGE)
    await expect(page.getByRole('heading', { level: 1, name: open.title })).toBeVisible()
    const request = page.getByRole('button', { name: REQUESTS_COPY.request.request })
    const requested = page.getByRole('button', { name: REQUESTS_COPY.request.requested })
    // A retry finds the request the first attempt made.
    await expect(request.or(requested)).toBeVisible()
    if (await request.isVisible()) await request.click()
    await expect(requested).toBeDisabled()
    await expect(
      page.getByText(new RegExp(`^Requested by ${REQUESTS_COPY.request.you} on `, 'u')),
    ).toBeVisible()

    await page.goto('/')
    await openFromBrowse({ page, name: REQUESTS_COPY.title })
    await expect(checkOn(cardOf({ page, title: open.title }))).toBeAttached()

    await openFromManage({ page, name: COMMON_COPY.settings })
    await openSettingsSection({ page, section: SETTINGS_SECTIONS.requests })
    const row = page
      .getByRole('list', { name: SETTING_ROWS.requests.heading })
      .getByRole('listitem')
      .filter({ hasText: open.title })
    await expect(row.getByRole('link', { name: open.title })).toHaveAttribute('href', OPEN_PAGE)
    await expect(
      row.getByText(new RegExp(`^${REQUESTS_COPY.kinds[ITEM_TYPES.movie]} `, 'u')),
    ).toBeVisible()
    // Searching until the server next reads Radarr, then waiting in its queue.
    const standings = [REQUEST_STATUSES.searching, REQUEST_STATUSES.willDownload].map(
      (status) => REQUESTS_COPY.statuses[status].label,
    )
    await expect(row.getByText(new RegExp(`^(${standings.join('|')})$`, 'u'))).toBeVisible()
  })

  // After the request above, which the filter reads.
  test('hides what is requested already, says so in the address, and shows it again', async ({
    page,
  }) => {
    await page.goto(comingSoonShelfPath(UPCOMING_SHELVES.movies))
    const main = page.locator('main')
    const requested = main.getByRole('listitem').filter({ hasText: open.title })
    const free = main.getByRole('listitem').filter({ hasText: out.title })
    const hide = page.getByRole('checkbox', { name: REQUESTS_COPY.shelfPage.hideRequested })
    await expect(requested).toBeVisible()

    await hide.check()
    await expect(requested).toHaveCount(0)
    await expect(free).toBeVisible()
    const { name, value } = HIDE_REQUESTED_SEARCH
    await expect(page).toHaveURL(new RegExp(`\\?${name}=${value}$`, 'u'))

    await page.reload()
    await expect(free).toBeVisible()
    await expect(requested).toHaveCount(0)
    await hide.uncheck()
    await expect(requested).toBeVisible()
  })
})
