import { expect, test } from '@playwright/test'
import { THEMES } from '@raven/core'
import { expectNoAxeViolations } from '@tooling/web/axe'

THEMES.forEach(({ id }) =>
  test(`the components have no axe-core violations in ${id}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.evaluate((theme) => {
      document.documentElement.dataset.theme = theme
    }, id)
    await expectNoAxeViolations({ page })
  }),
)
