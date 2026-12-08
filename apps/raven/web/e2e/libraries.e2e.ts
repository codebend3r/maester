import { expect, test } from '@playwright/test'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { COMMON_COPY } from '@/lib/copy'
import { LIBRARIES_COPY } from '@/pages/LibrariesPage/copy'
import { libraryOnLibraries, openLibraries } from '@/e2e/shell'

const { album, movie, show } = FIXTURE_SERVER

// Every library the fixture holds, by name.
const LIBRARIES = [movie.library, show.library, album.library] as const

test.describe('Libraries', () => {
  test('lists every library under their count, and opens one', async ({ page }) => {
    await openLibraries({ page })
    await expect(
      page.getByText(
        new RegExp(`^${LIBRARIES_COPY.libraries(LIBRARIES.length)}${COMMON_COPY.separator}`, 'u'),
      ),
    ).toBeVisible()
    await Promise.all(
      LIBRARIES.map((name) => expect(libraryOnLibraries({ page, name })).toBeVisible()),
    )

    await libraryOnLibraries({ page, name: movie.library }).click()
    await expect(page.getByRole('heading', { level: 1, name: movie.library })).toBeVisible()
    await expect(page.getByRole('link', { name: movie.title, exact: true })).toBeVisible()
  })
})
