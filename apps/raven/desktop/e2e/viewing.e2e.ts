import { expect, type Page, test } from '@playwright/test'
import { ROUTES, isProgressChange, isWatchedChange } from '@raven/core'
import {
  FIXTURE_LIBRARIES,
  FIXTURE_MEDIA,
  FIXTURE_MOVIE_NAMES,
  FIXTURE_TITLES,
} from '@/e2e/fixtureLibrary'
import { bodiesSentTo } from '@/e2e/fixtureRequests'
import { MEDIA_PATHS } from '@/e2e/fixtureServer'
import { goHome, heading } from '@/e2e/harness'
import {
  clockOf,
  control,
  expectClockAdvancing,
  expectPlayingNatively,
  leavePlayer,
  PLAYER_COPY,
  SURFACE,
  wake,
} from '@/e2e/playerView'
import { WEB_COPY } from '@/e2e/webCopy'
import { openFromBrowse, openFromShelf, openSeason, toggle } from '@/e2e/webPages'
import { webSession } from '@/e2e/webSession'

const EPISODE_COUNT = 2
// How far into the 30 second film the viewer stops: past this, and well short of its last 10 seconds.
const STOPPED_PAST_SECONDS = 10

type ResumeProps = { page: Page; stoppedAt: number }

/**
 * Plays the first film again from Home's Continue watching: mpv carries on from `stoppedAt`. The
 * clock is seeded with the spot before mpv loads, so only a moving one is mpv's own.
 */
const resumeFromContinueWatching = async ({ page, stoppedAt }: ResumeProps) => {
  await page
    .getByRole('region', { name: WEB_COPY.continueWatching })
    .getByRole('link', { name: WEB_COPY.playTitle(FIXTURE_MOVIE_NAMES.first), exact: true })
    .click()
  await expect(heading({ page, name: FIXTURE_MOVIE_NAMES.first })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute(SURFACE.attribute, SURFACE.native)
  await expectClockAdvancing(page)
  expect(await clockOf(page)).toBeGreaterThanOrEqual(Math.floor(stoppedAt))
}

// What the account has watched, as the web's pages show and change it, in the app's window.
test.describe.serial('what is watched, in Raven', () => {
  const session = webSession({ isViewingKept: true })

  test.beforeAll(session.start)
  test.afterAll(session.stop)

  // Every watched change the page has sent the server, in order.
  const watchedChanges = (): boolean[] =>
    bodiesSentTo({
      requests: session.server().requests,
      method: ROUTES.setWatched.method,
      path: ROUTES.setWatched.path,
      guard: isWatchedChange,
    }).map((change) => change.watched)

  // The last spot the page saved for the first film, in seconds; null before it saved one.
  const savedSpot = (): number | null =>
    bodiesSentTo({
      requests: session.server().requests,
      method: ROUTES.saveProgress.method,
      path: MEDIA_PATHS.progress(FIXTURE_MEDIA.first),
      guard: isProgressChange,
    }).at(-1)?.position ?? null

  // The spot an earlier test left the first film at; it fails when none was saved.
  const stoppedSpot = (): number => {
    const spot = savedSpot()
    if (spot === null) throw new Error('No spot was saved for the film.')
    return spot
  }

  test('marks a film watched and takes the mark off', async () => {
    const { page } = session.running()
    await openFromShelf({ page, library: FIXTURE_LIBRARIES.movies, title: FIXTURE_TITLES.first })
    const watched = toggle({ page, name: WEB_COPY.watched })
    await expect(watched).toHaveAttribute('aria-pressed', 'false')
    await expect(watched).toHaveText(WEB_COPY.watchedValues.no)

    await watched.click()
    await expect(watched).toHaveAttribute('aria-pressed', 'true')
    await expect(watched).toHaveText(WEB_COPY.watchedValues.yes)
    await expect.poll(watchedChanges).toEqual([true])

    await watched.click()
    await expect(watched).toHaveAttribute('aria-pressed', 'false')
    await expect.poll(watchedChanges).toEqual([true, false])
  })

  test("counts a season's watched episodes as each is marked", async () => {
    const { page } = session.running()
    await openFromShelf({ page, library: FIXTURE_LIBRARIES.shows, title: FIXTURE_TITLES.show })
    await openSeason({ page })
    const episodes = page.getByRole('region', { name: WEB_COPY.episodes })
    const mark = episodes.getByRole('button', {
      name: WEB_COPY.watchedEpisode(FIXTURE_TITLES.firstEpisode),
      exact: true,
    })
    const count = (watched: number) =>
      episodes.getByText(WEB_COPY.watchedOf({ watched, count: EPISODE_COUNT }), { exact: true })
    await expect(count(0)).toBeVisible()

    await mark.click()
    await expect(count(1)).toBeVisible()

    await mark.click()
    await expect(count(0)).toBeVisible()
  })

  test('lists a film under Favourites once its heart is pressed, and lets it go again', async () => {
    const { page } = session.running()
    await openFromShelf({ page, library: FIXTURE_LIBRARIES.movies, title: FIXTURE_TITLES.first })
    const heart = toggle({ page, name: WEB_COPY.favourite })
    await expect(heart).toHaveAttribute('aria-pressed', 'false')
    await heart.click()
    await expect(heart).toHaveAttribute('aria-pressed', 'true')

    await openFromBrowse({ page, name: WEB_COPY.favourites })
    await expect(heading({ page, name: WEB_COPY.favourites })).toBeVisible()
    await expect(page.getByRole('link', { name: FIXTURE_TITLES.first, exact: true })).toBeVisible()

    await openFromShelf({ page, library: FIXTURE_LIBRARIES.movies, title: FIXTURE_TITLES.first })
    await expect(heart).toHaveAttribute('aria-pressed', 'true')
    await heart.click()
    await expect(heart).toHaveAttribute('aria-pressed', 'false')
    await openFromBrowse({ page, name: WEB_COPY.favourites })
    await expect(page.getByText(WEB_COPY.noFavourites)).toBeVisible()
    await expect(page.getByRole('link', { name: FIXTURE_TITLES.first, exact: true })).toHaveCount(0)
  })

  test('keeps a film played part way under Continue watching, with its spot on its page', async () => {
    const { page } = session.running()
    await goHome({ page })
    await expect(page.getByRole('region', { name: WEB_COPY.continueWatching })).toHaveCount(0)

    await openFromShelf({ page, library: FIXTURE_LIBRARIES.movies, title: FIXTURE_TITLES.first })
    await page.getByRole('link', { name: WEB_COPY.play, exact: true }).click()
    await expectPlayingNatively({ page, title: FIXTURE_MOVIE_NAMES.first })
    await (await control({ page, name: PLAYER_COPY.skipForward })).click()
    await expect.poll(() => clockOf(page)).toBeGreaterThan(STOPPED_PAST_SECONDS)
    await (await control({ page, name: PLAYER_COPY.pause })).click()

    await wake(page)
    await page.getByRole('button', { name: PLAYER_COPY.back, exact: true }).click()
    await expect(heading({ page, name: FIXTURE_TITLES.first })).toBeVisible()
    await expect.poll(savedSpot).toBeGreaterThan(STOPPED_PAST_SECONDS)
    await expect(page.getByRole('link', { name: WEB_COPY.resumeFrom })).toBeVisible()
    await expect(page.getByRole('link', { name: WEB_COPY.fromStart, exact: true })).toBeVisible()
    await expect(toggle({ page, name: WEB_COPY.watched })).toHaveText(WEB_COPY.watchedSoFar)
    await expect(page.getByText(WEB_COPY.timeLeft)).toBeVisible()

    await goHome({ page })
    const waiting = page.getByRole('region', { name: WEB_COPY.continueWatching })
    await expect(
      waiting.getByRole('link', { name: FIXTURE_MOVIE_NAMES.first, exact: true }),
    ).toBeVisible()
    await expect(
      waiting.getByRole('link', { name: FIXTURE_MOVIE_NAMES.second, exact: true }),
    ).toHaveCount(0)
  })

  test('resumes a server title from where it stopped, opened again in the same sitting', async () => {
    const { page } = session.running()
    await resumeFromContinueWatching({ page, stoppedAt: stoppedSpot() })
    await (await control({ page, name: PLAYER_COPY.pause })).click()
    await leavePlayer({ page })
  })

  test('resumes a server title from where it stopped, once Raven is opened again', async () => {
    const stoppedAt = stoppedSpot()
    await session.relaunch()
    const { page } = session.running()
    await expect(heading({ page, name: WEB_COPY.home })).toBeVisible()
    await resumeFromContinueWatching({ page, stoppedAt })
    await leavePlayer({ page })
  })
})
