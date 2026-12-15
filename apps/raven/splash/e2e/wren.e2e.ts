import { expect } from '@playwright/test'
import { SPLASH_COPY } from '@/copy'
import { GITHUB_RELEASES, LATEST } from '@/e2e/releasesFixture'
import {
  ATTRIBUTES,
  BREW_COMMANDS,
  LINKS,
  NAVS,
  PAGE_COPY,
  SITE_PAGES,
  expectBrewCopy,
  expectPage,
  navLink,
  open,
  refuseReleases,
  test,
} from '@/e2e/site'
import { CATALOGS, PLATFORMS, downloadMenu, parseReleases, platformList } from '@/releases'

const [desktop] = parseReleases({ releases: GITHUB_RELEASES, catalogs: [CATALOGS.wrenDesktop] })
if (desktop === undefined) throw new Error('The fixture holds no Wren desktop release')
const [devices] = parseReleases({ releases: GITHUB_RELEASES, catalogs: [CATALOGS.wren] })
if (devices === undefined) throw new Error('The fixture holds no Wren device release')

const MAC_OFFER = downloadMenu({ release: desktop, platform: PLATFORMS.mac })
const VERSION_LINE = SPLASH_COPY.versionLine({
  version: LATEST.version,
  platforms: platformList({ release: desktop }),
  date: LATEST.date,
}).trim()
const TV_APK = devices.files.find(
  (file) => file.label === CATALOGS.wren.downloads['android-tv.apk'].label,
)
if (TV_APK === undefined) throw new Error('The fixture holds no Wren Android TV APK')
const KEYS = { escape: 'Escape' } as const

test.describe("Wren's page", () => {
  test('offers only Wren desktop downloads and opens the Wren web app', async ({ page }) => {
    await open({ page, sitePage: SITE_PAGES.wren })
    const menu = page.locator('details')
    const button = menu.locator('summary')
    await expect(button).toHaveText(MAC_OFFER.title)
    await expect(page.getByText(VERSION_LINE)).toBeVisible()
    await button.click()
    const files = menu.getByRole('link')
    await expect(files).toHaveCount(MAC_OFFER.files.length)
    await Promise.all(
      MAC_OFFER.files.map((file, index) =>
        expect(files.nth(index)).toHaveAttribute(ATTRIBUTES.href, file.url),
      ),
    )
    await page.keyboard.press(KEYS.escape)
    await expect(files.first()).toBeHidden()
    await button.click()
    await page.getByRole('heading', { level: 1 }).click()
    await expect(files.first()).toBeHidden()
    await expect(page.getByRole('link', { name: PAGE_COPY.openTheWebApp })).toHaveAttribute(
      ATTRIBUTES.href,
      LINKS.wrenWebApp,
    )
    await expect(page.getByRole('link', { name: SPLASH_COPY.everyVersion })).toHaveAttribute(
      ATTRIBUTES.href,
      SITE_PAGES.devBuilds.path,
    )
  })

  test('keeps a GitHub fallback when release downloads cannot be loaded', async ({ page }) => {
    await refuseReleases({ page })
    await open({ page, sitePage: SITE_PAGES.wren })
    const menu = page.locator('details')
    await expect(menu.locator('summary')).toHaveText(PAGE_COPY.downloadWren)
    await menu.locator('summary').click()
    await expect(menu.getByRole('link', { name: PAGE_COPY.latestOnGitHub })).toHaveAttribute(
      ATTRIBUTES.href,
      LINKS.latestRelease,
    )
    await expect(page.getByText(PAGE_COPY.forWrenComputers)).toBeVisible()
  })

  test('explains TV installation and leads to Wren TV APKs in dev builds', async ({ page }) => {
    await open({ page, sitePage: SITE_PAGES.wren })
    await expect(page.getByRole('heading', { name: PAGE_COPY.wrenTvInstall })).toBeVisible()
    await expect(page.getByText(PAGE_COPY.tvAddress)).toBeVisible()
    await page.getByRole('link', { name: PAGE_COPY.wrenTvDownload }).click()
    await expectPage({ page, sitePage: SITE_PAGES.devBuilds })
    await expect(page.getByRole('link', { name: TV_APK.label })).toHaveAttribute(
      ATTRIBUTES.href,
      TV_APK.url,
    )
  })

  test('gives the Homebrew commands, and copies them at a click', async ({ page }) => {
    await open({ page, sitePage: SITE_PAGES.wren })
    await expectBrewCopy({ page, command: BREW_COMMANDS.wren })
  })

  test('says how to install on iPhone, iPad and Apple TV through TestFlight', async ({ page }) => {
    await open({ page, sitePage: SITE_PAGES.wren })
    await expect(page.getByRole('heading', { name: PAGE_COPY.appleInstall })).toBeVisible()
    await expect(page.getByRole('link', { name: PAGE_COPY.wrenTestFlight })).toHaveAttribute(
      ATTRIBUTES.href,
      LINKS.wrenTestFlight,
    )
  })

  test('leads to Raven and dev builds from its navigation', async ({ page }) => {
    await open({ page, sitePage: SITE_PAGES.wren })
    await expect(navLink({ page, nav: NAVS.project, name: PAGE_COPY.source })).toHaveAttribute(
      ATTRIBUTES.href,
      LINKS.source,
    )
    await navLink({ page, nav: NAVS.project, name: PAGE_COPY.raven }).click()
    await expectPage({ page, sitePage: SITE_PAGES.raven })
    await open({ page, sitePage: SITE_PAGES.wren })
    await navLink({ page, nav: NAVS.footer, name: PAGE_COPY.raven }).click()
    await expectPage({ page, sitePage: SITE_PAGES.raven })
    await open({ page, sitePage: SITE_PAGES.wren })
    await navLink({ page, nav: NAVS.project, name: PAGE_COPY.devBuilds }).click()
    await expectPage({ page, sitePage: SITE_PAGES.devBuilds })
  })
})
