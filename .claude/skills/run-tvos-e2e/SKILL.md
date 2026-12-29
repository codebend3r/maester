---
name: run-tvos-e2e
description: >-
  Use when running the Apple TV end to end suites locally on a Mac, Raven's and Wren's: the `🎬 Build Raven Apple TV`, `🎬 E2E Raven Apple TV`, `🎵 Build Wren Apple TV` and `🎵 E2E Wren Apple TV` steps of CI's `🍎 Build iPhone, iPad and Apple TV` and `🍎 E2E iPhone, iPad and Apple TV` jobs, or `@raven/app:e2e:tvos` and `@wren/tv:e2e:tvos`: "run the Apple TV CI locally", "run the tvOS e2e", "run the Wren Apple TV e2e", "run the Siri Remote test", "reproduce the Apple TV build and E2E jobs", "the Apple TV check failed, run it here", "run ci:raven:tvos", "run ci:wren:tv:tvos". Covers the one command that runs both suites, each suite's own command, what they install, their Nx caching, and what appears on screen. Not the iPhone and iPad suites (`run-ios-e2e`).
---

# Run the Apple TV end to end suites locally

Two suites, on macOS with Apple silicon, each the local twin of a step of the `🍎 Build iPhone, iPad and Apple TV` job in `.github/workflows/pull-request-checks.yml` and one of the `🍎 E2E iPhone, iPad and Apple TV` job in `.github/workflows/e2e-tests.yml`:

| #   | Suite             | Root script       | CI step                 | Simulator  | Tests                        | Scheme             |
| --- | ----------------- | ----------------- | ----------------------- | ---------- | ---------------------------- | ------------------ |
| 10  | Raven on Apple TV | `ci:raven:tvos`   | `🎬 E2E Raven Apple TV` | `raven-tv` | `apps/raven/app/tvos-e2e`    | `RavenRemoteTests` |
| 14  | Wren on Apple TV  | `ci:wren:tv:tvos` | `🎵 E2E Wren Apple TV`  | `wren-tv`  | `apps/wren/wren-tv/tvos-e2e` | `WrenRemoteTests`  |

The numbers are the suites' in `bun e2e` (`run-all-e2e`). One command runs both, in that order, from the repo root:

```bash
bun e2e --only 10,14
```

It is `scripts/run_all_e2e.sh`. Asked for the Apple TV suites without an app named, run both; asked for Raven's or Wren's alone, run that one. Run it yourself in the background (up to an hour cold, since each app has a Release build of its own) and report each suite as it finishes. It runs past Nx's cache, so every test really runs; keeps going after a failure; tries a failed suite once more and calls a pass then **flaky**; writes each suite's output to a log of its own; and ends with a table of results, minutes and log paths. `--cached` lets Nx restore a suite that already passed with the same inputs, and `--no-retry` makes a failure final. Before starting, tell the user what will appear on screen (below).

The tests are not Maestro (it cannot drive tvOS) but XCUITests in Swift, which each app's tvOS prebuild adds to its Xcode project as the scheme above.

## One suite alone

Each root script runs its whole job, and takes Nx's arguments for the tests:

```bash
bun ci:raven:tvos                        # Raven on Apple TV
bun ci:wren:tv:tvos                      # Wren on Apple TV
bun ci:wren:tv:tvos -- --skip-nx-cache   # the tests for real, even on a cached pass
bun ci:wren:tv:tvos build                # one step: tools, build, pods, simulator, install or e2e
```

## What a suite does

`scripts/ci_device.sh apple-tv` and `scripts/ci_device.sh wren-apple-tv`, the rows of `tooling/ci/devices.json`, over the same steps in `scripts/local_ci_tvos.sh`:

| Step                        | What runs                                                                                                                                                                                          | Nx cached    |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Tools                       | Installs what is missing with Homebrew: `ffmpeg`, `jq`, `cocoapods`, `ccache`; checks for Node 22.18 or newer. Downloads the tvOS simulator runtime matching Xcode's SDK when there is none (8 GB) | no           |
| Install                     | `bun install --frozen-lockfile`                                                                                                                                                                    | no           |
| Build the libraries         | `scripts/build_app_libraries.sh`: every library the apps and the server read, once, so the server and the build do not both rebuild them                                                           | yes          |
| Start the fixture server    | `@raven/server:serve:fixture` in the background on `:8490`, unless something already listens there                                                                                                 | no, a server |
| Build                       | `@raven/app:build:tvos` or `@wren/tv:build:tvos`: the tvOS prebuild (`expo prebuild`, `pod install`, the test target), then `xcodebuild`'s Release build                                           | yes          |
| Check the pods              | The app's `ios/` is a TV project (`SDKROOT = appletvos`) and `Podfile.lock` matches `Pods/Manifest.lock`, since `expo prebuild` exits 0 when `pod install` fails                                   | no, instant  |
| Wait for the fixture        | Waits up to three minutes for the server to listen, which it does only once it is ready                                                                                                            | no           |
| Boot the Apple TV simulator | Reuses `raven-tv` or `wren-tv` on the SDK's runtime, or makes it (CI's Apple TV 4K, 3rd generation)                                                                                                | no           |
| Install the build           | `xcrun simctl install` of `Raven.app` or `Wren.app`                                                                                                                                                | no, instant  |
| Apple TV end to end         | `@raven/app:e2e:tvos` or `@wren/tv:e2e:tvos`: `xcodebuild test` of the scheme on that simulator, then a screenshot of where it ended                                                               | yes          |

CI's last steps (zipping and uploading the simulator app and the screenshot) are left out: the builds stay at `apps/raven/app/build/tvos/Build/Products/Release-appletvsimulator/Raven.app` and `apps/wren/wren-tv/build/tvos/Build/Products/Release-appletvsimulator/Wren.app`, and the script prints where the screenshot went.

Raven's `ios/` is shared with its iPhone build: a cached `build:tvos` restores the TV project over an iPhone one, so `ci:raven:ios` and `ci:raven:tvos` can run one after the other, never at the same time. Wren on TV is a project of its own (`@wren/tv`), whose `ios/` is only ever the TV's.

## Environment and caching

Both suites set `APP_VARIANT=development`, `EXPO_PUBLIC_RAVEN_BYPASS_ORIGIN=http://127.0.0.1:8490`, `DEVELOPER_DIR` (`/Applications/Xcode.app/Contents/Developer` unless set) and `TVOS_SIMULATOR` (`raven-tv` or `wren-tv`). They are Nx inputs, so the cache keys stay the same run to run. The fixture server a suite started stops when it ends, pass or fail.

With the app (its Swift tests included), its dependencies, the server's `src/`, the variables and the Xcode version unchanged, the build is restored and a passing test replays in seconds through a root script. The tools, the simulator and the fixture server still run, since they are not tasks Nx can cache. A failure is never cached. `bun e2e --only 10,14` skips the tests' cache by default; a root script needs `-- --skip-nx-cache` for that. The arguments go to the test's `nx run`, so the builds stay cached either way.

## On screen

- **Simulator** (on Xcode 27, **DeviceHub**, which replaced it) opens each suite's Apple TV in turn (`raven-tv`, then `wren-tv`) and boots it to the tvOS home screen. `bun e2e` closes what it opened after each suite; a root script leaves it open.
- During the builds, nothing new: Expo, CocoaPods and `xcodebuild` print to the terminal.
- Raven is driven with the Siri Remote, test by test: the film played from Home, left with Menu and found under Continue watching; holding Right and Left through it; a show's season and episode; a track played and stopped; the libraries, studios and requests; the watched mark; search; Settings' tabs; sign-in by code; and the owner's Streams. `DevicePlaybackTests` is skipped, since it needs a real Apple TV.
- Wren is driven the same way, in one test: Home with Shuffle all focused, the album **Morning Chorus** opened and played, Menu back to Home with First Light named in the sidebar, the music paused, then Library, Albums, and the sidebar's Stop, which takes the playing row away.
- Xcode's test runner may briefly show **RavenRemoteTests-Runner** or **WrenRemoteTests-Runner** on the Apple TV as it starts; that is the test, not a second app to dismiss.
- Ask the user not to click in Simulator or press keys while it runs; a stray press moves the focus and fails the test.
- The terminal prints `xcodebuild`'s test output, ending in `** TEST SUCCEEDED **` or `** TEST FAILED **`.

## Afterwards

On a failure, report the failing suite, test and assertion, and point at the app's `build/tvos-e2e/Logs/Test` (under `apps/raven/app` or `apps/wren/wren-tv`: the result bundle, which `open` shows in Xcode, with the tests' screenshots), the suite's log from the results table and the fixture log the script names, what CI uploads as "End to end logs".

## Common mistakes

- Running `ci:raven:ios` and `ci:raven:tvos` at once: both write `apps/raven/app/ios/`.
- Running both Apple TV suites at once in two terminals: each builds the libraries, and a library build deletes its `dist` first, which fails whatever reads it with `Cannot find module`. `bun e2e --only 10,14` runs them one after the other.
- Running the steps by hand with `bun run` inside `apps/raven/app` or `apps/wren/wren-tv`: that skips the Nx cache and the job's environment. Go through the root scripts, or `bunx nx run` for one target.
- Leaving a fixture server running between runs: a Raven run stopped part way leaves the film under Continue watching, which a fresh fixture server clears, so let the script start its own.
