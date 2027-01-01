import { expect, type Page, test } from '@playwright/test'
import {
  AUTH_ROUTES,
  DEVICE_LINK_PATH,
  PAGE_ORIGIN,
  SERVER_METHODS,
  shownDeviceCode,
} from '@raven/core'
import { FIXTURE_AUTH_PATHS } from '@raven/core/fixtureAuth'
import { DEVICE_RPC_PATHS, FIXTURE_ACCOUNT } from '@/e2e/fixtureAuth'
import { requestsTo } from '@/e2e/fixtureRequests'
import { heading, signIn } from '@/e2e/harness'
import { WEB_COPY } from '@/e2e/webCopy'
import { openSettings, openSettingsSection } from '@/e2e/webPages'
import { webSession } from '@/e2e/webSession'

// The TVs asking to be signed in: the code each shows and the name it gave itself.
const TVS = {
  approved: { code: 'BCDFGHJK', deviceName: 'Living room TV' },
  turnedDown: { code: 'LMNPQRST', deviceName: 'Bedroom TV' },
} as const
// A whole code no TV is showing.
const UNKNOWN_CODE = 'VWXZVWXZ'
const LINK_URL = `${PAGE_ORIGIN}${DEVICE_LINK_PATH}`

type EnterCodeProps = { page: Page; code: string }

// Types a TV's code on the link page and goes on with it.
const enterCode = async ({ page, code }: EnterCodeProps) => {
  await page.getByRole('textbox', { name: WEB_COPY.link.code }).fill(code)
  await page.getByRole('button', { name: WEB_COPY.link.continue, exact: true }).click()
}

// The account's own pages in the app's window: signing a TV in by its code, signing out and in.
test.describe.serial('the account in Raven', () => {
  const session = webSession()

  test.beforeAll(session.start)
  test.afterAll(session.stop)

  // The device sign-in calls the page has made to the stand-in Auth, to the function at `path`.
  const deviceCalls = (path: string) =>
    requestsTo({ requests: session.server().requests, method: SERVER_METHODS.post, path })

  test("names the TV a typed code belongs to and approves it, from Settings' Sign in a TV", async () => {
    const { page } = session.running()
    const fixture = session.server()
    fixture.showDeviceCode(TVS.approved)

    await openSettings({ page })
    await openSettingsSection({ page, name: WEB_COPY.sections.account })
    await page.getByRole('link', { name: WEB_COPY.enterCode, exact: true }).click()
    await expect(heading({ page, name: WEB_COPY.link.enterTitle })).toBeVisible()
    await expect(page).toHaveURL(LINK_URL)

    // Typed as a person reads it off the TV: in small letters, with its dash.
    const typed = shownDeviceCode(TVS.approved.code).toLowerCase()
    const proceed = page.getByRole('button', { name: WEB_COPY.link.continue, exact: true })
    await expect(proceed).toBeDisabled()
    await page.getByRole('textbox', { name: WEB_COPY.link.code }).fill(typed)
    await proceed.click()

    await expect(heading({ page, name: WEB_COPY.link.confirmTitle })).toBeVisible()
    await expect(page.getByText(TVS.approved.deviceName, { exact: true })).toBeVisible()
    await expect(page.getByText(FIXTURE_ACCOUNT.email, { exact: true })).toBeVisible()
    await expect(page.getByText(shownDeviceCode(TVS.approved.code), { exact: true })).toBeVisible()
    // Naming the device signs nothing in: only the approval does.
    expect(fixture.approvedDeviceCodes()).toEqual([])

    await page.getByRole('button', { name: WEB_COPY.link.approve, exact: true }).click()
    await expect(heading({ page, name: WEB_COPY.link.approvedTitle })).toBeVisible()
    expect(fixture.approvedDeviceCodes()).toEqual([TVS.approved.code])
    // Each call went out once, as the signed-in account.
    const calls = [
      ...deviceCalls(DEVICE_RPC_PATHS.request),
      ...deviceCalls(DEVICE_RPC_PATHS.approve),
    ]
    expect(calls).toHaveLength(2)
    expect(calls.every(({ hasBearer }) => hasBearer)).toBe(true)
  })

  test('says so for a code no TV is showing, and for one already used', async () => {
    const { page } = session.running()
    const fixture = session.server()
    await page.goto(LINK_URL)
    await expect(heading({ page, name: WEB_COPY.link.enterTitle })).toBeVisible()

    await enterCode({ page, code: UNKNOWN_CODE })
    await expect(heading({ page, name: WEB_COPY.link.unknownTitle })).toBeVisible()

    // A code is good for one approval: the TV signed in a moment ago is no longer waiting.
    await enterCode({ page, code: TVS.approved.code })
    await expect(page).toHaveURL(new RegExp(`${TVS.approved.code}$`, 'u'))
    await expect(heading({ page, name: WEB_COPY.link.unknownTitle })).toBeVisible()
    await expect(page.getByRole('button', { name: WEB_COPY.link.approve })).toHaveCount(0)
    expect(fixture.approvedDeviceCodes()).toEqual([TVS.approved.code])
  })

  test('signs no TV in when the viewer says it is not theirs', async () => {
    const { page } = session.running()
    const fixture = session.server()
    fixture.showDeviceCode(TVS.turnedDown)

    await enterCode({ page, code: TVS.turnedDown.code })
    await expect(heading({ page, name: WEB_COPY.link.confirmTitle })).toBeVisible()
    await expect(page.getByText(TVS.turnedDown.deviceName, { exact: true })).toBeVisible()

    await page.getByRole('button', { name: WEB_COPY.link.cancel, exact: true }).click()
    await expect(heading({ page, name: WEB_COPY.home })).toBeVisible()
    expect(fixture.approvedDeviceCodes()).toEqual([TVS.approved.code])
  })

  test('signs out from the account menu, and signs in again', async () => {
    const { page } = session.running()
    const fixture = session.server()
    const signOuts = () =>
      fixture.requests.filter(
        ({ method, path }) =>
          method === SERVER_METHODS.post && path.startsWith(FIXTURE_AUTH_PATHS.logout),
      ).length
    expect(signOuts()).toBe(0)

    await page.getByRole('button', { name: WEB_COPY.account, exact: true }).click()
    await page.getByRole('menuitem', { name: WEB_COPY.signOut, exact: true }).click()
    await expect(heading({ page, name: WEB_COPY.signInTitle })).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`^${PAGE_ORIGIN}${AUTH_ROUTES.signIn}`, 'u'))
    expect(signOuts()).toBe(1)

    // Signed out, an address inside the app leads back to the sign-in page.
    await page.goto(`${PAGE_ORIGIN}/`)
    await expect(heading({ page, name: WEB_COPY.signInTitle })).toBeVisible()

    await signIn({ page })
    expect(page.url()).toBe(`${PAGE_ORIGIN}/`)
  })
})
