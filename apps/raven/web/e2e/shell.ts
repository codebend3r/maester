import { expect, type Locator, type Page } from '@playwright/test'
import { SETTINGS_NAV_COPY, type SettingsSectionId } from '@raven/ui/headless'
import { APP_SHELL_COPY } from '@/components/AppShell/copy'
import { COMMON_COPY } from '@/lib/copy'
import { LIBRARIES_COPY } from '@/pages/LibrariesPage/copy'

type SideLinkProps = { page: Page; name: string }

const sideMenu = ({ page }: PageProps): Locator =>
  page.getByRole('navigation', { name: APP_SHELL_COPY.main })

// A link in the side menu, which every page but the player draws.
const sideLink = ({ page, name }: SideLinkProps): Locator =>
  sideMenu({ page }).getByRole('link', { name, exact: true })

// Opens one of the browsing places in the row along the top of the page.
export const openFromBrowse = async ({ page, name }: SideLinkProps) => {
  await page
    .getByRole('navigation', { name: APP_SHELL_COPY.browse })
    .getByRole('link', { name, exact: true })
    .click()
}

// Unfolds the side menu's Manage button, which starts folded, and answers the menu.
const unfoldManage = async ({ page }: PageProps): Promise<Locator> => {
  const menu = sideMenu({ page })
  const manage = menu.getByRole('button', { name: APP_SHELL_COPY.manage, exact: true })
  if ((await manage.getAttribute('aria-expanded')) !== 'true') {
    await manage.click()
  }
  return menu
}

// Opens a place under the side menu's Manage button, unfolding it first.
export const openFromManage = async ({ page, name }: SideLinkProps) => {
  await unfoldManage({ page })
  await sideLink({ page, name }).click()
}

/**
 * Opens Downloads from the side menu. While a download is under way its link goes on to say how
 * many are in progress, so it is found by how its name starts.
 */
export const openDownloads = async ({ page }: PageProps) => {
  const menu = await unfoldManage({ page })
  await menu.getByRole('link', { name: new RegExp(`^${COMMON_COPY.downloads}`, 'u') }).click()
}

// Opens Libraries from the side menu, and waits for the page.
export const openLibraries = async ({ page }: PageProps) => {
  await page.goto('/')
  await openFromManage({ page, name: COMMON_COPY.libraries })
  await expect(page.getByRole('heading', { level: 1, name: COMMON_COPY.libraries })).toBeVisible()
}

/**
 * A library's link on Libraries, found in its own row, the one whose button unfolds or folds it:
 * the row along the top of the page links to Music too.
 */
export const libraryOnLibraries = ({ page, name }: SideLinkProps): Locator => {
  const unfold = new RegExp(
    `^(${LIBRARIES_COPY.expand(name)}|${LIBRARIES_COPY.collapse(name)})$`,
    'u',
  )
  return page
    .getByRole('listitem')
    .filter({ has: page.getByRole('button', { name: unfold }) })
    .getByRole('link', { name, exact: true })
}

type ShelfOnHomeProps = { page: Page; library: string }

// A library's shelf on Home, scrolled to as a viewer would: a row reads its titles only once it nears the screen.
export const shelfOnHome = async ({ page, library }: ShelfOnHomeProps): Promise<Locator> => {
  const shelf = page.getByRole('region', { name: library })
  // The row's stand-in gives way to its shelf as it is read, so the scroll is tried again until one holds.
  await expect(() => shelf.scrollIntoViewIfNeeded({ timeout: 1_000 })).toPass()
  return shelf
}

// Opens a library from its shelf's heading on Home, which shelves every library while none is pinned.
export const openLibraryFromHome = async ({ page, name }: SideLinkProps) => {
  await page.goto('/')
  const shelf = await shelfOnHome({ page, library: name })
  await shelf.getByRole('link', { name, exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
}

type OpenFromShelfProps = { page: Page; library: string; title: string }

// Opens a title's page from its library's shelf on Home.
export const openFromShelf = async ({ page, library, title }: OpenFromShelfProps) => {
  await page.goto('/')
  const shelf = await shelfOnHome({ page, library })
  await shelf.getByRole('link', { name: title, exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
}

type PageProps = { page: Page }

type SettingsSectionProps = PageProps & { section: SettingsSectionId }

// A section's link in Settings' own list, which is marked while it is open.
export const settingsSection = ({ page, section }: SettingsSectionProps): Locator =>
  page
    .getByRole('navigation', { name: SETTINGS_NAV_COPY.title })
    .getByRole('link', { name: SETTINGS_NAV_COPY.sections[section], exact: true })

// Opens one of Settings' sections, and waits for it.
export const openSettingsSection = async (props: SettingsSectionProps) => {
  await settingsSection(props).click()
  await expect(
    props.page.getByRole('heading', {
      level: 2,
      name: SETTINGS_NAV_COPY.sections[props.section],
    }),
  ).toBeVisible()
}

/**
 * Marks the open title watched and then not, which also clears any spot saved for it, so the
 * fixture is left as it was found.
 */
export const markWatchedAndBack = async ({ page }: PageProps) => {
  const watched = page.getByRole('button', { name: COMMON_COPY.watched, exact: true })
  await watched.click()
  await expect(watched).toHaveAttribute('aria-pressed', 'true')
  await watched.click()
  await expect(watched).toHaveAttribute('aria-pressed', 'false')
}
