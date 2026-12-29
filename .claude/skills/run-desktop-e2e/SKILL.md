---
name: run-desktop-e2e
description: >-
  Use when running the Mac desktop end to end suites locally on a Mac, Raven's and Wren's: the `🎬 E2E Raven Mac desktop` and `🎵 E2E Wren Mac desktop` CI jobs, or `@raven/desktop:e2e` and `@wren/desktop:e2e`: "run the desktop e2e", "run the Desktop end to end check locally", "run the Playwright tests for Raven", "run the Wren desktop e2e", "run the Wren for Mac e2e", "the desktop e2e failed, run it here", "reproduce the desktop-e2e job", "run ci:desktop:e2e", "run wren:desktop:e2e". Covers the one command that runs both suites, each suite's own command, what they install, their Nx caching, the traces and what appears on screen. Not Raven for Windows (`run-all-e2e`).
---

# Run the Mac desktop end to end suites locally

Two suites, on macOS with Apple silicon, each the local twin of a job in `.github/workflows/e2e-tests.yml`, which CI runs on main once a pull request merges:

| #   | Suite         | Root script        | CI job                                         | Tests                        | App's fixed port |
| --- | ------------- | ------------------ | ---------------------------------------------- | ---------------------------- | ---------------- |
| 4   | Raven for Mac | `ci:desktop:e2e`   | `🎬 E2E Raven Mac desktop` (`desktop-e2e`)     | `apps/raven/desktop/e2e`     | 47484            |
| 5   | Wren for Mac  | `wren:desktop:e2e` | `🎵 E2E Wren Mac desktop` (`wren-desktop-e2e`) | `apps/wren/wren-desktop/e2e` | 47485            |

The numbers are the suites' in `bun e2e` (`run-all-e2e`). One command runs both, in that order, from the repo root:

```bash
bun e2e --only 4,5
```

It is `scripts/run_all_e2e.sh`. Asked for the desktop suites without an app named, run both; asked for Raven's or Wren's alone, run that one. Run it yourself in the background and report each suite as it finishes. It runs past Nx's cache, so every test really runs; keeps going after a failure; tries a failed suite once more and calls a pass then **flaky**; writes each suite's output to a log of its own; and ends with a table of results, minutes and log paths. `--cached` lets Nx restore a suite that already passed with the same inputs, and `--no-retry` makes a failure final. Before starting, tell the user what will appear on screen (below).

**Quit Raven.app and Wren.app first** (ask the user to): each app serves its page from one fixed port, so a suite cannot run beside its installed app, and `bun e2e` refuses to start while either port is taken.

The tests are Playwright driving `electron .` (the unpackaged app, never the packaged one) against fixture servers they start themselves, so there is no server to start by hand. Raven's also start a fake Supabase Auth; Wren's run without accounts, against `@raven/server`'s fixture.

## One suite alone

```bash
bun ci:desktop:e2e                        # Raven for Mac
bun ci:desktop:e2e -- --skip-nx-cache     # for real, even on a cached pass
bun wren:desktop:e2e                      # Wren for Mac
bun wren:desktop:e2e --skip-nx-cache      # for real, even on a cached pass
```

## What Raven's suite does

`bun ci:desktop:e2e` is `scripts/ci_desktop_e2e.sh`:

| Step               | What runs                                                                                                                                                                                                                                                                                                                                                          | Nx cached |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| Tools              | Checks for Xcode (it cannot be installed from the shell, so the script stops and says so) and installs `ffmpeg` when missing                                                                                                                                                                                                                                       | no        |
| Install            | `bun install --frozen-lockfile`                                                                                                                                                                                                                                                                                                                                    | no        |
| libmpv             | Uses `libs/raven/mpv/resources/darwin-arm64` when the addon is there. Otherwise downloads CI's `raven-native-handoff-<sha>` (the addon, its dylibs and the source-built ffmpeg) from the newest run that has it and was built from the same addon sources (`libs/raven/mpv/native` and the build recipe in `libs/raven/mpv/src/build`) as this checkout, with `gh` | no        |
| Desktop end to end | `@raven/desktop:e2e`: its dependencies first (`@raven/web`'s and the desktop's `build`, cached, `install:electron`, and `@raven/mpv:build:native`, cached, which rebuilds libmpv or the addon when its sources changed) , then `playwright test`, one test at a time                                                                                               | yes       |

It sets `DEVELOPER_DIR` (`/Applications/Xcode.app/Contents/Developer` unless set): `xcodebuild -version` is in the target's cache key and fails under the Command Line Tools that `xcode-select` points at. It sets `RAVEN_E2E_FFMPEG`, the ffmpeg that makes the test clips, to CI's source-built one when the handoff brought it, else Homebrew's.

The handoff lives 30 days. When no recent run has it, the script stops; the other way is `bun mpv:native` (the full native toolchain in the `get-started` skill, and a long build), which is the user's to choose. The script skips a run whose addon sources differ from this checkout's. An addon already in `libs/raven/mpv/resources/darwin-arm64` skips the download; the e2e target's `@raven/mpv:build:native` dependency then brings it up to date with this checkout, restoring libmpv from the Nx cache or building it (about 4 minutes, with the native toolchain) when the build recipe changed. `gh` must be signed in; if it is not, ask the user to run `! gh auth login`, never sign in for them.

## What Wren's suite does

`bun wren:desktop:e2e` is `nx run @wren/desktop:e2e` and nothing else: no libmpv, since Wren's page plays its music itself, and no tools or install step. On a checkout that has not been set up, run `bun install --frozen-lockfile` and `brew install ffmpeg` (it encodes the fixture's clips) first.

Nx builds what it needs, cached: `@wren/web`, `@wren/desktop`'s main process and `@shared/server`, and runs `install:electron`, which is not cached. Then `playwright test` starts the fixture on port 8494 and runs the specs one at a time:

| Spec                 | Covers                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------ |
| `launch.e2e.ts`      | One window on Home from the web host, `/api` reaching the fixture, the server in Settings, the album playing |
| `menu.e2e.ts`        | The menu bar, the window hiding on close and Show Wren bringing it back, Help opening the web site           |
| `security.e2e.ts`    | The CSP, the refused `Host`, links going to the browser                                                      |
| `windowState.e2e.ts` | The window's place across a relaunch                                                                         |

## Caching

With an app, its dependencies' production files and the architecture unchanged (and, for Raven, the Xcode version), a pass replays in seconds through a root script and no window opens. A failure is never cached. `bun e2e --only 4,5` skips the cache by default; a root script needs `--skip-nx-cache`, as above.

## On screen

- Raven: a **Raven** window (an unpackaged Electron app, so the Dock shows Electron's icon) opens, does its test and closes, then the next one opens: dozens in a row, each coming to the front.
- Raven's windows show its web pages: sign-in against the fake Auth, the library, Downloads, Settings, the player's controls. There is no video picture and no sound: mpv runs headless and Chromium's audio output is off, so a playing title shows the player's controls over a blank stage.
- Wren: a **Wren** window opens for each spec and stays for all its tests, so only a handful open. They show Home, Settings, the album **Morning Chorus** and Now Playing; one hides and comes back, and one is closed and opened again. The album plays with no sound, since Chromium's audio output is off.
- Every window runs on a throwaway profile, never the data of the Raven or Wren installed on this Mac.
- Ask the user not to click or type in the windows while it runs; a stolen focus or keypress can fail a test.
- The terminal prints Playwright's list reporter: each test with a pass or fail mark and its time.

## Afterwards

On a failure, report the failing suite and tests, and point at `apps/raven/desktop/test-results/` or `apps/wren/wren-desktop/test-results/` (what CI uploads as "End to end traces") and the suite's log from the results table. To replay one, with the user's say-so:

```bash
bunx playwright show-trace <the app's folder>/test-results/<test folder>/trace.zip
```

That opens Playwright's **Trace Viewer** as its own window, with the test's steps, screenshots and network calls.

## Common mistakes

- Running `playwright test` in `apps/raven/desktop` or `apps/wren/wren-desktop`: it bypasses the Nx cache and the target's dependencies (`build`, `install:electron` and, for Raven, `@raven/mpv:build:native`), so it can test a stale build or a stale libmpv. Go through the root scripts.
- `Port 47485 is in use. Quit Wren, then run the suite again.`: the installed Wren is open, often with its window hidden, since closing the window does not quit it.
- Running both suites at once in two terminals: their builds share libraries, and a library build deletes its `dist` first. `bun e2e --only 4,5` runs them one after the other.
