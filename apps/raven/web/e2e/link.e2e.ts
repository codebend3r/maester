import { type APIRequestContext, type Page, expect, test } from '@playwright/test'
import {
  DEVICE_CLAIM_STATUSES,
  DEVICE_LINK_PARAM,
  DEVICE_LINK_PATH,
  DEVICE_SIGN_IN_FUNCTION_PATH,
  isDeviceClaim,
  isRecord,
  isString,
  shownDeviceCode,
  toQueryString,
} from '@raven/core'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { AUTH_SCREEN_COPY } from '@/components/AuthScreen/copy'
import { COMMON_COPY } from '@/lib/copy'
import { LINK_COPY } from '@/pages/LinkPage/copy'
import { SIGN_IN_COPY } from '@/pages/SignInPage/copy'

const { user, paths, params } = FIXTURE_SERVER.accounts

// What the TV asking calls itself, as raven on an Apple TV does.
const TV = 'Raven on Apple TV'

// A whole code no TV is showing.
const UNKNOWN_CODE = 'ZZZZZZZZ'

type RequestProps = { request: APIRequestContext }

// A sign-in a TV started: the secret it asks with, and the code it shows.
type Waiting = { deviceCode: string; userCode: string }

// Starts a sign-in in the fixture's stand-in Supabase project, as a TV on its sign-in screen does.
const startTvSignIn = async ({ request }: RequestProps): Promise<Waiting> => {
  const response = await request.post(`${paths.pending}?${toQueryString({ [params.device]: TV })}`)
  const body: unknown = await response.json()
  if (!isRecord(body) || !isString(body.deviceCode) || !isString(body.userCode)) {
    throw new Error('The fixture started no sign-in')
  }
  return { deviceCode: body.deviceCode, userCode: body.userCode }
}

type ClaimProps = RequestProps & { deviceCode: string }

// What the TV hears the next time it asks whether its code was approved.
const claim = async ({ request, deviceCode }: ClaimProps) => {
  const response = await request.post(DEVICE_SIGN_IN_FUNCTION_PATH, { data: { deviceCode } })
  const body: unknown = await response.json()
  if (!isDeviceClaim(body)) throw new Error('The fixture answered no claim')
  return body
}

type OpenSignedInProps = { page: Page; path: string }

/**
 * Opens a page as a signed-out phone does: the gate sends it to sign in, and the fixture's
 * account signing in brings it back to the page it asked for.
 */
const openSignedIn = async ({ page, path }: OpenSignedInProps) => {
  await page.goto(path)
  await expect(page.getByRole('heading', { name: SIGN_IN_COPY.title })).toBeVisible()
  await page.getByRole('textbox', { name: AUTH_SCREEN_COPY.email }).fill(user.email)
  await page.getByRole('textbox', { name: SIGN_IN_COPY.password }).fill(user.password)
  await page.getByRole('button', { name: COMMON_COPY.signIn, exact: true }).click()
}

type LinkPathProps = { code: string }

// The address a TV's QR code holds, less its origin.
const linkPath = ({ code }: LinkPathProps): string =>
  `${DEVICE_LINK_PATH}?${toQueryString({ [DEVICE_LINK_PARAM]: shownDeviceCode(code) })}`

type ExpectAskProps = { page: Page; userCode: string }

// The ask names the device, the account it would sign in as and the code, before anything is approved.
const expectAsk = async ({ page, userCode }: ExpectAskProps) => {
  await expect(page.getByRole('heading', { name: LINK_COPY.confirmTitle })).toBeVisible()
  await expect(page.getByText(TV, { exact: true })).toBeVisible()
  await expect(page.getByText(user.email, { exact: true })).toBeVisible()
  await expect(page.getByText(shownDeviceCode(userCode), { exact: true })).toBeVisible()
}

test.describe('Signing in a TV by its code', () => {
  // The fixture is accountless until asked: it offers its account for these tests alone.
  test.beforeEach(async ({ request }) => {
    await request.post(paths.offer)
  })

  test.afterEach(async ({ request }) => {
    await request.post(paths.reset)
  })

  test('a scanned code names the TV, the account and the code, and Approve signs the TV in', async ({
    page,
    request,
  }) => {
    const { deviceCode, userCode } = await startTvSignIn({ request })
    await openSignedIn({ page, path: linkPath({ code: userCode }) })
    await expectAsk({ page, userCode })
    expect(await claim({ request, deviceCode })).toEqual({ status: DEVICE_CLAIM_STATUSES.pending })

    await page.getByRole('button', { name: LINK_COPY.approve, exact: true }).click()
    await expect(page.getByRole('heading', { name: LINK_COPY.approvedTitle })).toBeVisible()
    await expect(page.getByText(LINK_COPY.approvedLead)).toBeVisible()

    // The TV's next ask is handed a session of the account that approved it.
    const claimed = await claim({ request, deviceCode })
    if (claimed.status !== DEVICE_CLAIM_STATUSES.approved) {
      throw new Error(`The TV's claim came back ${claimed.status}`)
    }
    expect(claimed.session.email).toBe(user.email)
    expect(claimed.session.userId).toBe(user.id)
  })

  test('a code no TV is showing says so, and takes the right one typed in its place', async ({
    page,
    request,
  }) => {
    const { userCode } = await startTvSignIn({ request })
    await openSignedIn({ page, path: linkPath({ code: UNKNOWN_CODE }) })
    await expect(page.getByRole('heading', { name: LINK_COPY.unknownTitle })).toBeVisible()
    await expect(page.getByText(LINK_COPY.unknownLead)).toBeVisible()
    await expect(page.getByRole('button', { name: LINK_COPY.approve, exact: true })).toHaveCount(0)

    await page.getByRole('textbox', { name: LINK_COPY.code }).fill(shownDeviceCode(userCode))
    await page.getByRole('button', { name: LINK_COPY.continue, exact: true }).click()
    await expectAsk({ page, userCode })
  })

  test('a code typed by hand, in any case and without its dash, is approved the same way', async ({
    page,
    request,
  }) => {
    const { deviceCode, userCode } = await startTvSignIn({ request })
    await openSignedIn({ page, path: DEVICE_LINK_PATH })
    await expect(page.getByRole('heading', { name: LINK_COPY.enterTitle })).toBeVisible()
    await expect(page.getByText(LINK_COPY.enterLead)).toBeVisible()

    // Half a code is not one: Continue waits for all eight letters.
    const code = page.getByRole('textbox', { name: LINK_COPY.code })
    const next = page.getByRole('button', { name: LINK_COPY.continue, exact: true })
    await code.fill(userCode.slice(0, 4))
    await expect(next).toBeDisabled()
    await code.fill(userCode.toLowerCase())
    await next.click()
    await expectAsk({ page, userCode })

    await page.getByRole('button', { name: LINK_COPY.approve, exact: true }).click()
    await expect(page.getByRole('heading', { name: LINK_COPY.approvedTitle })).toBeVisible()
    expect((await claim({ request, deviceCode })).status).toBe(DEVICE_CLAIM_STATUSES.approved)
  })

  test('Not my TV approves nothing and goes home', async ({ page, request }) => {
    const { deviceCode, userCode } = await startTvSignIn({ request })
    await openSignedIn({ page, path: linkPath({ code: userCode }) })
    await expectAsk({ page, userCode })

    await page.getByRole('button', { name: LINK_COPY.cancel, exact: true }).click()
    await expect(page).toHaveURL(/\/$/u)
    expect(await claim({ request, deviceCode })).toEqual({ status: DEVICE_CLAIM_STATUSES.pending })
  })
})
