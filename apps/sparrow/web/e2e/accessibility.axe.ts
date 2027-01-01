import { type Page, expect, test } from '@playwright/test'
import { CONTENT_TYPES } from '@shared/http'
import { expectNoAxeViolations } from '@tooling/web/axe'
import { CASE_MESSAGE, REPLY, SCENES, type Scene, TURN_STREAM, answerOf } from '@/e2e/scenes'
import { SIGN_IN_COPY } from '@/components/SignIn/copy'
import { COMPOSER_COPY } from '@/components/Composer/copy'
import { ROUTES } from '@/lib/api'
import { CHAT_PAGE_COPY } from '@/pages/ChatPage/copy'

type OpenSceneProps = { page: Page; scene: Scene }

const openScene = async ({ page, scene }: OpenSceneProps): Promise<void> => {
  await page.route('**/api/**', (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname === ROUTES.chat)
      return route.fulfill({ contentType: CONTENT_TYPES.eventStream, body: TURN_STREAM })
    const { status, body } = answerOf({ scene, pathname })
    return route.fulfill({ status, json: body })
  })
  await page.goto('/')
}

test.describe('Accessibility', () => {
  test('the sign-in page has no axe-core violations', async ({ page }) => {
    await openScene({ page, scene: SCENES.signIn })
    await expect(page.getByRole('heading', { name: SIGN_IN_COPY.heading })).toBeVisible()
    await expectNoAxeViolations({ page })
  })

  test('the page of an account not approved yet has no axe-core violations', async ({ page }) => {
    await openScene({ page, scene: SCENES.notApproved })
    await expect(page.getByText(CHAT_PAGE_COPY.notApproved)).toBeVisible()
    await expectNoAxeViolations({ page })
  })

  test('a new chat has no axe-core violations', async ({ page }) => {
    await openScene({ page, scene: SCENES.chat })
    await expect(page.getByLabel(COMPOSER_COPY.label)).toBeVisible()
    await expectNoAxeViolations({ page })
  })

  test('the sandbox and a full reply have no axe-core violations', async ({ page }) => {
    await openScene({ page, scene: SCENES.sandbox })
    await page.getByRole('button', { name: CASE_MESSAGE }).click()
    await expect(page.getByText(REPLY)).toBeVisible()
    await expectNoAxeViolations({ page })
  })
})
