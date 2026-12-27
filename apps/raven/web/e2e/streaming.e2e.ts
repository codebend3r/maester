import { type APIRequestContext, type Locator, type Page, expect } from '@playwright/test'
import { type AdminUnlockRequest, pathFor, ROUTES, STREAMING_COPY } from '@raven/core'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { HEADERS, HTTP_STATUSES } from '@shared/http'
import { APP_SHELL_COPY } from '@/components/AppShell/copy'
import { AUTH_SCREEN_COPY } from '@/components/AuthScreen/copy'
import { APP_PATHS } from '@/lib/appPaths'
import { COMMON_COPY } from '@/lib/copy'
import { SIGN_IN_COPY } from '@/pages/SignInPage/copy'
import { STREAMS_COPY } from '@/pages/StreamsPage/copy'
import { playFilm, test } from '@/e2e/playerView'

const { user, paths } = FIXTURE_SERVER.accounts

// Whoever plays the film, on the fixture's one browser, is one person however many streams it holds.
const WATCHING = 1

// A page asks who is streaming every ten seconds, and the server forgets a quiet stream after thirty.
const NOTICE_MS = 20_000
const QUIET_MS = 60_000
// Well inside those thirty seconds, so only Stop can have ended a stream that goes this soon.
const STOPPED_MS = 10_000

type PageProps = { page: Page }

// What the indicator's name ends in, whatever number of people it starts with.
const OPENS_STREAMS = STREAMING_COPY.openStreams(WATCHING).slice(
  STREAMING_COPY.people(WATCHING).length,
)

// The indicator in the page's corner, whatever number it says.
const pillOf = ({ page }: PageProps): Locator =>
  page.getByRole('link', { name: new RegExp(`${OPENS_STREAMS}$`, 'u') })

const menuOf = ({ page }: PageProps): Locator =>
  page.getByRole('navigation', { name: APP_SHELL_COPY.main })

type NamedProps = { name: string; people: number }

// What a row of the side menu is called while `people` stream: its own name alone for nobody.
const countedName = ({ name, people }: NamedProps): string =>
  people === 0 ? name : `${name}${APP_SHELL_COPY.noteSuffix(STREAMING_COPY.people(people))}`

type CountedProps = PageProps & { people: number }

// Manage says the count while it is folded, and its Streams row once it is not; the menu is left folded.
const expectMenuCount = async ({ page, people }: CountedProps) => {
  const menu = menuOf({ page })
  const folded = countedName({ name: APP_SHELL_COPY.manage, people })
  await menu.getByRole('button', { name: folded, exact: true }).click()
  const streams = countedName({ name: STREAMING_COPY.title, people })
  await expect(menu.getByRole('link', { name: streams, exact: true })).toBeVisible()
  await menu.getByRole('button', { name: APP_SHELL_COPY.manage, exact: true }).click()
}

type RequestProps = { request: APIRequestContext }

// Lets a browser manage the fixture, which has no accounts: its admin lock goes off for that browser's cookie alone.
const unlockAdmin = async ({ request }: RequestProps) => {
  const data: AdminUnlockRequest = { password: FIXTURE_SERVER.adminPassword }
  const answer = await request.post(ROUTES.unlockAdmin.path, { data })
  expect(answer.ok()).toBe(true)
}

/**
 * Waits until the server lists no stream, one an earlier test left included. A page shows no
 * indicator before its first answer either, so its absence there would not say so.
 */
const untilNobodyStreams = async ({ request }: RequestProps) => {
  const listed = async (): Promise<unknown> =>
    (await request.get(ROUTES.listLiveStreams.path)).json()
  await expect.poll(listed, { timeout: QUIET_MS }).toEqual([])
}

test.describe('Who is streaming', () => {
  // `page` plays the film, since the suite clears what its `page` played; another tab watches for it.
  test('shows whoever manages how many are streaming, opens Streams, and goes once nobody is', async ({
    page,
    context,
  }) => {
    test.setTimeout(240_000)
    await unlockAdmin({ request: context.request })
    await untilNobodyStreams({ request: context.request })
    const desk = await context.newPage()
    await desk.goto('/')
    await expect(menuOf({ page: desk })).toBeVisible()
    await expect(pillOf({ page: desk })).toHaveCount(0)
    await expectMenuCount({ page: desk, people: 0 })

    await page.bringToFront()
    await playFilm({ page })
    await desk.bringToFront()

    const pill = desk.getByRole('link', { name: STREAMING_COPY.openStreams(WATCHING), exact: true })
    await expect(pill).toBeVisible({ timeout: NOTICE_MS })
    await expect(pill).toContainText(STREAMING_COPY.streaming(WATCHING))
    await expectMenuCount({ page: desk, people: WATCHING })

    await pill.click()
    await expect(desk).toHaveURL(new RegExp(`${APP_PATHS.streams}$`, 'u'))
    // Under Streaming alone: the page lists the film again when an earlier test left a download of it.
    const streams = desk.getByRole('region', { name: STREAMS_COPY.streaming })
    await expect(streams.getByRole('heading', { name: FIXTURE_SERVER.movie.title })).toBeVisible()

    // The player left, its stream is over once it has been quiet a while, and the counts go with it.
    await page.goto('about:blank')
    await expect(desk.getByText(STREAMING_COPY.nobodyStreaming)).toBeVisible({ timeout: QUIET_MS })
    await expect(pillOf({ page: desk })).toHaveCount(0)
    await expectMenuCount({ page: desk, people: 0 })
  })

  // The film is read by address, with no player behind it to ask again once it is cut off.
  test('ends a stream as soon as Stop is pressed', async ({ page, context }) => {
    test.setTimeout(120_000)
    await playFilm({ page })
    const id = Number(new URL(page.url()).pathname.split('/').at(-1))
    const film = pathFor({ path: ROUTES.file.path, params: { id } })
    await page.goto('about:blank')
    await unlockAdmin({ request: context.request })
    await page.goto(APP_PATHS.streams)
    await expect(page.getByText(STREAMING_COPY.nobodyStreaming)).toBeVisible({ timeout: QUIET_MS })

    const read = await context.request.get(film, { headers: { [HEADERS.range]: 'bytes=0-1' } })
    expect(read.status()).toBe(HTTP_STATUSES.partialContent)
    const stop = page.getByRole('region', { name: STREAMS_COPY.streaming }).getByRole('button', {
      name: new RegExp(`${STREAMING_COPY.stop} ${FIXTURE_SERVER.movie.title}`, 'u'),
    })
    await stop.click()
    await expect(stop).toHaveCount(0, { timeout: STOPPED_MS })
    await expect(page.getByText(STREAMING_COPY.nobodyStreaming)).toBeVisible()
  })

  test('never shows a member that anyone is streaming, nor asks the server', async ({
    page,
    browser,
    request,
  }) => {
    test.setTimeout(120_000)
    await playFilm({ page })
    // The browser that plays may manage, so the server tells it who is streaming.
    await unlockAdmin({ request: page.request })
    // The member's own browser, so their session never reaches the page that plays.
    const theirs = await browser.newContext()
    await request.post(paths.offer)
    try {
      const member = await theirs.newPage()
      const asked: string[] = []
      member.on('request', (each) => asked.push(new URL(each.url()).pathname))
      await member.goto('/')
      await member.getByRole('textbox', { name: AUTH_SCREEN_COPY.email }).fill(user.email)
      await member.getByRole('textbox', { name: SIGN_IN_COPY.password }).fill(user.password)
      await member.getByRole('button', { name: COMMON_COPY.signIn, exact: true }).click()
      await expect(menuOf({ page: member })).toBeVisible()
      await expect.poll(() => asked).toContain(ROUTES.getMe.path)

      const live = await page.request.get(ROUTES.listLiveStreams.path)
      expect(await live.json()).not.toEqual([])
      await expect(pillOf({ page: member })).toHaveCount(0)
      await expect(
        menuOf({ page: member }).getByText(STREAMING_COPY.title, { exact: true }),
      ).toHaveCount(0)
      expect(asked).not.toContain(ROUTES.listLiveStreams.path)
    } finally {
      await request.post(paths.reset)
      await theirs.close()
    }
  })
})
