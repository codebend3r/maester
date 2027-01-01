import { expect, type Locator, type Page } from '@playwright/test'
import { FIXTURE_TITLES } from '@/e2e/fixtureLibrary'
import { goHome, heading, shelfOnHome, sideLink } from '@/e2e/harness'
import { WEB_COPY } from '@/e2e/webCopy'

type PageProps = { page: Page }

type NamedProps = PageProps & { name: string }

// Opens a library's page from the heading of its shelf on Home.
export const openLibraryFromHome = async ({ page, name }: NamedProps): Promise<void> => {
  await goHome({ page })
  const shelf = await shelfOnHome({ page, library: name })
  await shelf.getByRole('link', { name, exact: true }).click()
  await expect(heading({ page, name })).toBeVisible()
}

type OpenFromShelfProps = PageProps & { library: string; title: string }

// Opens a title's page from its library's shelf on Home.
export const openFromShelf = async ({
  page,
  library,
  title,
}: OpenFromShelfProps): Promise<void> => {
  await goHome({ page })
  const shelf = await shelfOnHome({ page, library })
  await shelf.getByRole('link', { name: title, exact: true }).click()
  await expect(heading({ page, name: title })).toBeVisible()
}

// Opens the fixture's one season from its show's page.
export const openSeason = async ({ page }: PageProps): Promise<void> => {
  await page
    .getByRole('list', { name: WEB_COPY.seasons })
    .getByRole('link', { name: new RegExp(`^${FIXTURE_TITLES.season}`, 'u') })
    .click()
}

// Opens one of the browsing places in the row along the top of the page.
export const openFromBrowse = async ({ page, name }: NamedProps): Promise<void> => {
  await page
    .getByRole('navigation', { name: WEB_COPY.browse })
    .getByRole('link', { name, exact: true })
    .click()
}

// Settings, from the side menu.
export const openSettings = async ({ page }: PageProps): Promise<void> => {
  await sideLink({ page, name: WEB_COPY.settings }).click()
  await expect(heading({ page, name: WEB_COPY.settings })).toBeVisible()
}

// A section's link in Settings' own list, by its exact name; it is marked while it is open.
export const settingsSection = ({ page, name }: NamedProps): Locator =>
  page
    .getByRole('navigation', { name: WEB_COPY.settings, exact: true })
    .getByRole('link', { name, exact: true })

// Opens one of Settings' sections, and waits for it.
export const openSettingsSection = async ({ page, name }: NamedProps): Promise<void> => {
  await settingsSection({ page, name }).click()
  await expect(page.getByRole('heading', { level: 2, name, exact: true })).toBeVisible()
}

// A toggle of a title's page (its heart, its watched mark), by its exact name.
export const toggle = ({ page, name }: NamedProps): Locator =>
  page.getByRole('button', { name, exact: true })
