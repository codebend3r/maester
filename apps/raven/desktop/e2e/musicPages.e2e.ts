import { expect, test } from '@playwright/test'
import { SERVER_METHODS } from '@raven/core'
import { levelsOf, tapAudioPort } from '@/e2e/audioPort'
import { FIXTURE_MUSIC } from '@/e2e/fixtureMusic'
import { isTicketOnly, requestsTo } from '@/e2e/fixtureRequests'
import { MEDIA_PATHS } from '@/e2e/fixtureServer'
import { heading } from '@/e2e/harness'
import { WEB_COPY } from '@/e2e/webCopy'
import { openFromBrowse } from '@/e2e/webPages'
import { webSession } from '@/e2e/webSession'

// main sends at most 25 levels a second while mpv plays, so this many is mpv playing for a while.
const LEVELS_SEEN = 20
const LEVELS_WAIT_MS = 10_000

// The web's music pages in the app's window, whose tracks play in main's second mpv.
test.describe.serial("a server's music in Raven", () => {
  const session = webSession({ hasMusic: true })

  test.beforeAll(session.start)
  test.afterAll(session.stop)

  test("plays a track from its album's page in mpv, through the relay", async () => {
    const { page } = session.running()
    const fixture = session.server()
    await tapAudioPort({ page })

    await openFromBrowse({ page, name: WEB_COPY.music })
    await page.getByRole('link', { name: FIXTURE_MUSIC.albumTitle, exact: true }).click()
    await expect(heading({ page, name: FIXTURE_MUSIC.albumTitle })).toBeVisible()
    const tracks = page.getByRole('list', { name: WEB_COPY.tracks })
    await expect(tracks.getByRole('listitem')).toHaveCount(1)

    await tracks
      .getByRole('button', { name: WEB_COPY.playTrack(FIXTURE_MUSIC.trackTitle), exact: true })
      .click()
    await expect(
      tracks.getByRole('button', {
        name: WEB_COPY.pauseTrack(FIXTURE_MUSIC.trackTitle),
        exact: true,
      }),
    ).toBeVisible()
    const bar = page.getByRole('region', { name: WEB_COPY.miniPlayer })
    await expect(
      bar.getByRole('link', { name: new RegExp(`^${FIXTURE_MUSIC.trackTitle}`, 'u') }),
    ).toBeVisible()
    const pause = bar.getByRole('button', { name: WEB_COPY.pause, exact: true })
    await expect(pause).toBeVisible()

    // mpv plays it, not the page: main measures the sound and the bar's clock moves.
    await expect(page.locator('audio')).toHaveCount(0)
    await expect
      .poll(async () => (await levelsOf({ page })).length, { timeout: LEVELS_WAIT_MS })
      .toBeGreaterThanOrEqual(LEVELS_SEEN)
    const position = bar.getByRole('slider', { name: WEB_COPY.trackPosition })
    await expect.poll(async () => Number(await position.inputValue())).toBeGreaterThan(1)

    // mpv opened the music relay, which asked the server for the file with an account ticket alone.
    const files = requestsTo({
      requests: fixture.requests,
      method: SERVER_METHODS.get,
      path: MEDIA_PATHS.file(FIXTURE_MUSIC.track),
    }).filter(({ hasTicket }) => hasTicket)
    expect(files.length).toBeGreaterThan(0)
    expect(files.every(isTicketOnly)).toBe(true)

    await pause.click()
    await expect(
      tracks.getByRole('button', {
        name: WEB_COPY.playTrack(FIXTURE_MUSIC.trackTitle),
        exact: true,
      }),
    ).toBeVisible()

    // The bar's X stops the music and empties the queue, which takes the bar away.
    await bar.getByRole('button', { name: WEB_COPY.closePlayer }).click()
    await expect(bar).toBeHidden()
  })
})
