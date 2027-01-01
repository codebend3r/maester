/**
 * Tells the live page about each Playwright test as it starts and ends, one JSON line each.
 * Playwright loads it beside the suite's own reporter when PW_TEST_REPORTER names this file,
 * and calls it with arguments of its own, in their order.
 */

import { appendFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const STATES = {
  running: 'running',
  passed: 'passed',
  failed: 'failed',
  skipped: 'skipped',
} as const
type State = (typeof STATES)[keyof typeof STATES]

// What this reads of Playwright's own types, which the repo's root does not install.
type Test = {
  id: string
  expectedStatus: string
  location: { file: string }
  titlePath: () => readonly string[]
}
type Result = {
  status: string
  startTime: Date
  duration: number
  error?: { message?: string }
}
type Suite = { allTests: () => readonly Test[] }

type Listed = { id: string; path: readonly string[]; file: string }
type Line =
  | { cwd: string; tests: readonly Listed[] }
  | { id: string; state: State; started: number }
  | { id: string; state: State; seconds: number; note?: string }

const HOME_VARIABLE = 'LIVE_PAGES_HOME'
const NOTE_LENGTH = 200
const ESCAPE = String.fromCharCode(27)
const ANSI = new RegExp(`${ESCAPE}\\[[0-9;]*m`, 'g')

const home = process.env[HOME_VARIABLE] ?? join(homedir(), '.claude', 'live-pages')
const folder = join(home, 'e2e', 'playwright')
const file = join(folder, `${Date.now()}-${process.pid}.jsonl`)

// The page is a convenience: whatever goes wrong here never touches the suite.
const attempt = (write: () => void) => {
  try {
    write()
  } catch {
    return
  }
}

const say = (line: Line) => attempt(() => appendFileSync(file, `${JSON.stringify(line)}\n`))

type Ended = { test: Test; result: Result }
const stateOf = ({ test, result }: Ended): State => {
  if (result.status === STATES.skipped) return STATES.skipped
  return result.status === test.expectedStatus ? STATES.passed : STATES.failed
}

const noteOf = (result: Result) =>
  (result.error?.message ?? result.status).replace(ANSI, '').split('\n')[0]?.slice(0, NOTE_LENGTH)

class LiveReporter {
  printsToStdio() {
    return false
  }

  onBegin(_config: unknown, suite: Suite) {
    attempt(() => mkdirSync(folder, { recursive: true }))
    // A title path starts with the root, the project and the file, which the page shows apart.
    const tests = suite.allTests().map((test) => ({
      id: test.id,
      path: test.titlePath().slice(3),
      file: test.location.file,
    }))
    say({ cwd: process.cwd(), tests })
  }

  onTestBegin(test: Test, result: Result) {
    say({ id: test.id, state: STATES.running, started: result.startTime.getTime() / 1000 })
  }

  onTestEnd(test: Test, result: Result) {
    const state = stateOf({ test, result })
    const seconds = result.duration / 1000
    say({ id: test.id, state, seconds, ...(state === STATES.failed && { note: noteOf(result) }) })
  }
}

// Playwright loads a reporter through its default export.
export default LiveReporter
