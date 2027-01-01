import { expectNoAxeViolations } from '@tooling/web/axe'
import { SITE_PAGES, open, test } from '@/e2e/site'

test.describe('Accessibility', () => {
  Object.values(SITE_PAGES).forEach((sitePage) => {
    test(`${sitePage.path} has no axe-core violations`, async ({ page }) => {
      await open({ page, sitePage })
      await page.waitForLoadState('networkidle')
      await expectNoAxeViolations({ page })
    })
  })
})
