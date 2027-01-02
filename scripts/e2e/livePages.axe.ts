import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Page, expect, test } from '@playwright/test'
import { CONTENT_TYPES, HTTP_STATUSES } from '@shared/http/http'
import { expectNoAxeViolations } from '@tooling/web/axe'
import {
  CALLS,
  PHASES,
  type Snapshot,
  type PastRun as VerifyPastRun,
  STATES as VERIFY_STATES,
  UNITS,
} from '@verify/model'
import {
  DEVICES,
  JOB_STATES,
  KINDS,
  PLACE_STATES,
  PRODUCTS,
  type PastRun,
  type Run,
  STATES,
  WANTED,
} from '@live/model'

const ROOT = join(import.meta.dirname, '..', '..')
const LIVE = join(ROOT, 'scripts', 'live_pages')
const VERIFY = join(ROOT, '.claude', 'skills', 'maester-verify', 'dashboard')

// Every address is answered here, so the suite reaches no server, not even a live page's own.
const ORIGIN = 'http://live.test'
const SCHEMES = ['light', 'dark'] as const

const NOW = Date.now()
const SECONDS = Math.round(NOW / 1000)
const WHERE = { branch: 'a-branch', sha: 'e7855b84b', worktree: 'maester' } as const

// A branch only the history names, so a test can tell its page from the run's.
const PAST_BRANCH = 'a-past-branch'

// An end to end run with a suite in every state there is, and one test in each of them.
const RUN: Run = {
  kind: KINDS.e2e,
  written: SECONDS,
  done: false,
  over: false,
  started: SECONDS - 300,
  ended: null,
  where: WHERE,
  current: { id: 'now', state: PLACE_STATES.running, wanted: WANTED.run },
  queue: [{ ...WHERE, id: 'next', asked: SECONDS, wanted: WANTED.run, flags: [] }],
  shelves: [
    {
      title: 'Web and Mac',
      items: Object.values(STATES).map((state) => ({
        id: `suite-${state}`,
        title: `Suite ${state}`,
        device: DEVICES.laptop,
        product: PRODUCTS.raven,
        state,
        nx: { result: null, build: [3, 4] },
        started: SECONDS - 200,
        seconds: 80,
        tests: Object.values(STATES).map((each) => ({
          name: `A test ${each}`,
          group: 'Home',
          state: each,
          seconds: 2,
        })),
        lines: ['The last line it printed.'],
      })),
    },
  ],
  github: {
    pr: '621',
    url: `${ORIGIN}/pull`,
    groups: [
      {
        title: 'Checks',
        jobs: Object.values(JOB_STATES).map((state) => ({
          name: `Job ${state}`,
          state,
          started: SECONDS,
          link: `${ORIGIN}/job`,
        })),
      },
    ],
  },
}

const RUNS: readonly PastRun[] = [
  {
    id: 'past',
    where: { ...WHERE, branch: PAST_BRANCH },
    flags: [],
    started: SECONDS - 900,
    ended: SECONDS - 600,
    suites: Object.values(STATES).map((state) => ({ title: state, state, restored: false })),
  },
]

const VERIFY_WHERE = {
  worktree: 'maester',
  branch: 'a-branch',
  commit: 'e7855b84b',
  isChanged: true,
} as const

// A verify run with a task in every state there is, on two checks.
const SNAPSHOT: Snapshot = {
  id: 'verify-1',
  phase: PHASES.running,
  where: VERIFY_WHERE,
  args: [],
  design: 'design',
  writtenAt: NOW,
  startedAt: NOW - 60_000,
  endedAt: null,
  log: '/tmp/verify.log',
  tasks: ['test', 'lint:ts'].flatMap((target) =>
    Object.values(VERIFY_STATES).map((state) => ({
      id: `@raven/${state}:${target}`,
      project: `@raven/${state}`,
      target,
      state,
      startedAt: NOW - 30_000,
      seconds: 12,
      stat: { count: 40, unit: UNITS.tests },
      lines: state === VERIFY_STATES.failed ? ['The reason it failed.'] : [],
    })),
  ),
}

const VERIFY_RUNS: readonly VerifyPastRun[] = Object.values(VERIFY_STATES).map((state) => ({
  id: `verify-${state}`,
  where: { ...VERIFY_WHERE, branch: PAST_BRANCH },
  args: [],
  state,
  startedAt: NOW - 90_000,
  endedAt: NOW - 30_000,
  tasks: 10,
  hits: 4,
  checks: [{ title: 'Tests', state }],
}))

// A page as its updater makes it: one file, with its styles, its fonts and its script inside.
const bundled = (folder: string): string => {
  const out = mkdtempSync(join(tmpdir(), 'live-page-'))
  const page = join(folder, 'index.html')
  execFileSync('bun', ['build', '--compile', '--target=browser', page, `--outdir=${out}`], {
    cwd: folder,
    stdio: 'pipe',
  })
  const html = readFileSync(join(out, 'index.html'), 'utf8')
  rmSync(out, { recursive: true })
  return html
}

type Shown = { path: string; html: () => string; live?: unknown; runs?: unknown }

const PAGES = {
  front: {
    path: '/',
    html: () =>
      readFileSync(join(LIVE, 'front.html'), 'utf8').replace(
        '@@links@@',
        '<li><a href="/verify/">Verify</a></li>',
      ),
  },
  e2e: { path: '/e2e/', html: () => bundled(join(LIVE, 'web')), live: RUN, runs: RUNS },
  verify: { path: '/verify/', html: () => bundled(VERIFY), live: SNAPSHOT, runs: VERIFY_RUNS },
} as const satisfies Record<string, Shown>

type OpenProps = { page: Page; shown: Shown }

// Both pages answer to the same names, which their updaters write before the data.
const open = async ({ page, shown }: OpenProps): Promise<void> => {
  const html = shown.html()
  await page.route('**/*', (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname === shown.path) return route.fulfill({ contentType: CONTENT_TYPES.html, body: html })
    if (pathname.endsWith('/history/index.js'))
      return route.fulfill({ body: `${CALLS.runs}(${JSON.stringify(shown.runs)})` })
    if (pathname.endsWith('/data.js'))
      return route.fulfill({ body: `${CALLS.live}(${JSON.stringify(shown.live)})` })
    return route.fulfill({ status: HTTP_STATUSES.notFound, body: '' })
  })
  await page.goto(`${ORIGIN}${shown.path}`)
}

// Each page with what shows once it has read its data.
const READY = {
  front: 'Verify',
  e2e: 'Suite passed',
  verify: '@raven/passed',
} as const satisfies Record<keyof typeof PAGES, string>

const HISTORY = 'History'

SCHEMES.forEach((colorScheme) => {
  test.describe(`in ${colorScheme}`, () => {
    test.use({ colorScheme, contextOptions: { reducedMotion: 'reduce' } })

    test('the list of pages has no axe-core violations', async ({ page }) => {
      await open({ page, shown: PAGES.front })
      await expect(page.getByText(READY.front)).toBeVisible()
      await expectNoAxeViolations({ page })
    })

    test('the end to end page has none, nor its tests', async ({ page }) => {
      await open({ page, shown: PAGES.e2e })
      const suite = page.getByRole('button', { name: new RegExp(`${READY.e2e}$`, 'u') })
      await expect(suite).toBeVisible()
      await expectNoAxeViolations({ page })
      await suite.click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await expectNoAxeViolations({ page })
    })

    test('the verify page has none', async ({ page }) => {
      await open({ page, shown: PAGES.verify })
      await expect(page.getByText(READY.verify).last()).toBeAttached()
      await expectNoAxeViolations({ page })
    })

    test('the histories have none', async ({ page }) => {
      await open({ page, shown: PAGES.e2e })
      await page.getByRole('link', { name: HISTORY }).click()
      await expect(page.getByRole('main').getByText(PAST_BRANCH)).toBeVisible()
      await expectNoAxeViolations({ page })
      await page.unrouteAll()
      await open({ page, shown: PAGES.verify })
      await page.getByRole('link', { name: HISTORY }).click()
      await expect(page.getByRole('main').getByText(PAST_BRANCH).first()).toBeVisible()
      await expectNoAxeViolations({ page })
    })
  })
})
