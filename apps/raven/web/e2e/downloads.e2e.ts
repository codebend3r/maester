import { expect, test, type Locator, type Page } from '@playwright/test'
import { ROUTES, pathFor } from '@raven/core'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { DOWNLOAD_DIALOG_COPY } from '@/downloads/DownloadDialog/copy'
import { DOWNLOAD_ROW_COPY, DOWNLOADS_PAGE_COPY } from '@/downloads/DownloadsPage/copy'
import { LIBRARY_DOWNLOADS_COPY } from '@/downloads/LibraryDownloads/copy'
import { pauseByKey, timeOf } from '@/e2e/playerView'
import { markWatchedAndBack, openDownloads, openFromShelf, openLibraryFromHome } from '@/e2e/shell'
import { COMMON_COPY } from '@/lib/copy'
import { LIBRARY_COPY } from '@/pages/LibraryPage/copy'
import { CACHE_NAMES } from '@/serviceWorker/fetchStrategy'

const { movie } = FIXTURE_SERVER

// Long enough that the picture is really decoding from the file on disk.
const PLAYED_SECONDS = 2

type PageProps = { page: Page }

type RowButtonProps = PageProps & { action: string }

// The film's row's button for `action` on Downloads: its label starts with the action and the film.
const rowButton = ({ page, action }: RowButtonProps): Locator =>
  page.getByRole('button', {
    name: new RegExp(`^${DOWNLOAD_ROW_COPY.actionLabel({ action, label: movie.title })}`, 'u'),
  })

// The film's row's Delete button on Downloads, whose label starts with the film's.
const deleteButton = ({ page }: PageProps): Locator =>
  page.getByRole('button', {
    name: new RegExp(`^${DOWNLOAD_ROW_COPY.deleteLabel(movie.title)}`, 'u'),
  })

// Deletes the film's download from its row, confirmed, and waits for Downloads to say it is empty.
const deleteDownload = async ({ page }: PageProps) => {
  await deleteButton({ page }).click()
  await page.getByRole('button', { name: COMMON_COPY.delete, exact: true }).click()
  await expect(page.getByText(DOWNLOADS_PAGE_COPY.empty.browser)).toBeVisible()
}

// Opens the film's page and its Download dialog, and answers the dialog.
const openDownloadDialog = async ({ page }: PageProps): Promise<Locator> => {
  await openFromShelf({ page, library: movie.library, title: movie.title })
  await page.getByRole('button', { name: COMMON_COPY.download, exact: true }).click()
  return page.getByRole('dialog', { name: DOWNLOAD_DIALOG_COPY.title.browser })
}

// Asks for the film from its page and opens Downloads, where its row then is.
const downloadFilm = async ({ page }: PageProps) => {
  const dialog = await openDownloadDialog({ page })
  await dialog.getByRole('button', { name: COMMON_COPY.download, exact: true }).click()
  await openDownloads({ page })
}

// The film plays from the browser's own disk: its picture is the kept file's, and it moves.
const expectPlayingFromDisk = async ({ page }: PageProps) => {
  await expect(page.locator('video')).toHaveAttribute('src', /^blob:/u)
  await expect.poll(() => timeOf({ page }), { timeout: 30_000 }).toBeGreaterThan(PLAYED_SECONDS)
}

// Every ask about the copy a download is of, which the server makes before the browser fetches it.
const COPY_ASKS = `**${pathFor({ path: ROUTES.getDeviceDownload.path, params: { id: '*' } })}*`

test.describe('Downloads in the browser', () => {
  test('keeps a film in the browser, across a reload, and plays it from there', async ({
    page,
  }) => {
    test.setTimeout(150_000)
    // The film is an MKV, so the server makes its MP4 copy first, then the browser fetches it.
    await downloadFilm({ page })
    const play = rowButton({ page, action: COMMON_COPY.play })
    await expect(play).toBeVisible({ timeout: 90_000 })

    // The file and the list outlive the page: both are read back from the browser's own disk.
    await page.reload()
    await expect(play).toBeVisible()
    await play.click()
    await expectPlayingFromDisk({ page })
    await pauseByKey({ page })

    await page.goBack()
    await deleteDownload({ page })

    // The play and its spot reached the server, as a watch page's do: leave it as it was found.
    await openFromShelf({ page, library: movie.library, title: movie.title })
    await markWatchedAndBack({ page })
  })

  test('pauses a download under way and takes it up again', async ({ page }) => {
    test.setTimeout(150_000)
    const play = rowButton({ page, action: COMMON_COPY.play })
    const resume = rowButton({ page, action: DOWNLOAD_ROW_COPY.resume })
    /**
     * The fixture's film is fetched in a moment, so the server's word on its copy is held back
     * until the row offers Resume: the download is still under way when Pause is pressed.
     */
    await page.route(COPY_ASKS, async (route) => {
      await resume.waitFor()
      await route.continue()
    })
    await downloadFilm({ page })

    await rowButton({ page, action: COMMON_COPY.pause }).click()
    await expect(page.getByText(DOWNLOAD_ROW_COPY.paused, { exact: true })).toBeVisible()
    await expect(resume).toBeVisible()

    // Paused, it stays put once the server has answered, and across a reload.
    await page.unrouteAll({ behavior: 'wait' })
    await page.reload()
    await expect(resume).toBeVisible()
    await expect(play).toHaveCount(0)

    await resume.click()
    await expect(play).toBeVisible({ timeout: 90_000 })
    await expect(page.getByText(DOWNLOAD_ROW_COPY.paused, { exact: true })).toHaveCount(0)
  })

  test("lists a library's downloads in the library's own menu, plays one there and takes the entry away with the last", async ({
    page,
  }) => {
    test.setTimeout(150_000)
    const entry = page
      .getByRole('navigation', { name: LIBRARY_COPY.sections })
      .getByRole('link', { name: new RegExp(`^${COMMON_COPY.downloads}`, 'u') })
    const card = page
      .getByRole('list', { name: LIBRARY_DOWNLOADS_COPY.downloaded })
      .getByRole('listitem')
      .filter({ hasText: movie.title })

    // Nothing of the library is kept here yet, so its menu has no Downloads.
    await openLibraryFromHome({ page, name: movie.library })
    await expect(page.getByRole('navigation', { name: LIBRARY_COPY.sections })).toBeVisible()
    await expect(entry).toHaveCount(0)

    await downloadFilm({ page })
    await expect(rowButton({ page, action: COMMON_COPY.play })).toBeVisible({ timeout: 90_000 })

    await openLibraryFromHome({ page, name: movie.library })
    await entry.click()
    await expect(card).toBeVisible()
    await card
      .getByRole('button', {
        name: LIBRARY_DOWNLOADS_COPY.playTitle({ title: movie.title, season: null }),
      })
      .click()
    await expectPlayingFromDisk({ page })
    await pauseByKey({ page })

    // Its last download gone, the section says so, and the entry is not there on the next visit.
    await page.goBack()
    await card.getByRole('button', { name: DOWNLOAD_ROW_COPY.deleteLabel(movie.title) }).click()
    await card.getByRole('button', { name: COMMON_COPY.delete, exact: true }).click()
    await expect(page.getByText(LIBRARY_DOWNLOADS_COPY.empty(movie.library))).toBeVisible()
    await openLibraryFromHome({ page, name: movie.library })
    await expect(entry).toHaveCount(0)

    // The play and its spot reached the server: leave it as it was found.
    await openFromShelf({ page, library: movie.library, title: movie.title })
    await markWatchedAndBack({ page })
  })

  test('asks before it deletes a download, keeps it on Cancel and frees it on Delete', async ({
    page,
  }) => {
    test.setTimeout(150_000)
    await downloadFilm({ page })
    const play = rowButton({ page, action: COMMON_COPY.play })
    await expect(play).toBeVisible({ timeout: 90_000 })
    const question = page.getByText(
      new RegExp(`^${DOWNLOAD_ROW_COPY.deleteLabel(movie.title)}.*\\?`, 'u'),
    )

    await deleteButton({ page }).click()
    await expect(question).toBeVisible()
    await page.getByRole('button', { name: COMMON_COPY.cancel, exact: true }).click()
    await expect(question).toHaveCount(0)
    await expect(play).toBeVisible()

    await deleteDownload({ page })
    await expect(play).toHaveCount(0)

    /**
     * It is gone from the browser's own disk, not only from the page: a reload finds nothing,
     * and the film's page offers the download again.
     */
    await page.reload()
    await expect(page.getByText(DOWNLOADS_PAGE_COPY.empty.browser)).toBeVisible()
    const dialog = await openDownloadDialog({ page })
    await expect(
      dialog.getByRole('button', { name: COMMON_COPY.download, exact: true }),
    ).toBeEnabled()
    await expect(dialog.getByText(DOWNLOAD_DIALOG_COPY.alreadyDownloaded(movie.title))).toHaveCount(
      0,
    )
  })
})

test.describe('Downloads in the installed app', () => {
  // The other suites block the worker so each reaches the fixture; here it is what is under test.
  test.use({ serviceWorkers: 'allow' })

  test('opens to Downloads with no network, and plays a film from the disk', async ({
    page,
    context,
  }) => {
    test.setTimeout(150_000)
    await downloadFilm({ page })
    const play = rowButton({ page, action: COMMON_COPY.play })
    await expect(play).toBeVisible({ timeout: 90_000 })

    // The worker keeps the build's files as it sees them fetched: wait until it has stopped adding.
    let seenFiles = 0
    await expect
      .poll(
        async () => {
          const files = await page.evaluate(
            async (name) => (await (await caches.open(name)).keys()).length,
            CACHE_NAMES.assets,
          )
          const isSettled = files > 0 && files === seenFiles
          seenFiles = files
          return isSettled
        },
        { intervals: [1000], timeout: 30_000 },
      )
      .toBe(true)

    await context.setOffline(true)
    // Any page but one that needs no server: the kept shell opens, and gives way to Downloads.
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: COMMON_COPY.downloads })).toBeVisible()
    await play.click()
    await expectPlayingFromDisk({ page })
    await context.setOffline(false)
  })
})
