# Pull request checks, locally

Each `ci:*` command runs one CI job on this machine, so a check that fails on a pull request can be reproduced and fixed without pushing. Run them from the repo root.

| Command              | Script                      | What it runs                                                                                                                                                         | Needs          |
| -------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `bun ci:docker`      | `scripts/ci_docker.sh`      | The ✅ Checks job inside an Ubuntu 24.04 container with a fresh install, CI's pinned ffmpeg and no remote cache. Use it for failures that only show up on Linux CI. | Docker running |
| `bun ci:desktop:e2e` | `scripts/ci_desktop_e2e.sh` | The 🎬 E2E Raven Mac desktop check from `e2e-tests.yml`: Playwright tests against the unpackaged Raven.                                                              | macOS          |

## Devices

Each device's command runs its build job and its end to end job, which CI runs on two runners, through one driver, `scripts/ci_device.sh`, and the steps of its platform (`scripts/local_ci_ios.sh`, `local_ci_tvos.sh` or `local_ci_android.sh`). The devices, and everything a job differs by, are one table, `tooling/ci/devices.json`: `python3 scripts/ci_devices.py write` makes each device's root script, its suites in `tooling/ci/jobSuites.json` and the table below from it, and `scripts/tests/test_ci_devices.py` fails when one of them drifts.

<!-- devices: written by scripts/ci_devices.py, never by hand -->

| Command | Steps | Needs | What it runs |
| --- | --- | --- | --- |
| `bun ci:raven:ios` | `tools` `simulator` `build` `pods` `install` `e2e` `flows` | macOS and Xcode | The 🎬 Build Raven iPhone and 🎬 E2E Raven iPhone jobs: the iPhone simulator, the Release build, the pods check and the Maestro flows. |
| `bun ci:raven:ipad` | `tools` `simulator` `build` `pods` `install` `e2e` `flows` | macOS and Xcode | The 🎬 E2E Raven iPad job: the iPhone's build on an iPad simulator, `raven-pad`, with the same touch flows under a target of their own, but those that play video. |
| `bun ci:raven:ipad:player` | `tools` `simulator` `build` `pods` `install` `e2e` `flows` | macOS and Xcode | The 🎬 E2E Raven iPad player job: the touch Maestro flows that play video, on the build of `ci:raven:ios` and an iPad simulator of their own, `raven-pad-player`. |
| `bun ci:raven:tvos` | `tools` `build` `pods` `simulator` `install` `e2e` `flows` | macOS and Xcode | The 🎬 Build Raven Apple TV and 🎬 E2E Raven Apple TV jobs: the Release build for the Apple TV simulator, the pods check and the XCUITest driven by the Siri Remote. |
| `bun ci:raven:android-tv` | `tools` `emulator` `build` `emulator_wait` `install` `e2e` | The Android SDK and its emulator | The 🎬 Build Raven Android TV job and its end to end job: the Android TV emulator `raven_tv` (arm64), the Release APK and the Maestro flows the remote drives, but those that play video. It leaves the emulator running so the next run skips the boot. |
| `bun ci:raven:android-tv:player` | `tools` `emulator` `build` `emulator_wait` `install` `e2e` | The Android SDK and its emulator | The 🎬 E2E Raven Android TV player job: the Maestro flows the remote drives that play video, on the build and the emulator of `ci:raven:android-tv`. |
| `bun ci:raven:android` | `tools` `emulator` `build` `emulator_wait` `install` `e2e` | The Android SDK and its emulator | The 🎬 Build Raven Android phone job and its end to end job: the Android phone emulator `raven_phone` (arm64), the Release APK and the touch Maestro flows, but those that play video. It always drives that emulator, never an attached phone, and leaves it running. |
| `bun ci:raven:android:player` | `tools` `emulator` `build` `emulator_wait` `install` `e2e` | The Android SDK and its emulator | The 🎬 E2E Raven Android phone player job: the touch Maestro flows that play video, on the build and the emulator of `ci:raven:android`. |
| `bun ci:wren:ios` | `tools` `simulator` `build` `pods` `install` `e2e` `flows` | macOS and Xcode | The 🎵 Build Wren iPhone and 🎵 E2E Wren iPhone jobs: the iPhone simulator `wren-phone`, Wren's Release build, the pods check and the Maestro flows. |
| `bun ci:wren:ipad` | `tools` `simulator` `build` `pods` `install` `e2e` `flows` | macOS and Xcode | The 🎵 E2E Wren iPad job: the iPhone's build and flows on an iPad simulator, `wren-pad`. |
| `bun ci:wren:android` | `tools` `emulator` `build` `emulator_wait` `install` `e2e` | The Android SDK and its emulator | The 🎵 Build Wren Android job and its end to end job: the Android phone emulator `wren_phone` (arm64), Wren's Release APK and its Maestro flows. It leaves the emulator running. |
| `bun ci:wren:tv:tvos` | `tools` `build` `pods` `simulator` `install` `e2e` `flows` | macOS and Xcode | The 🎵 Build Wren Apple TV and 🎵 E2E Wren Apple TV jobs: Wren on TV's Release build for the Apple TV simulator, the pods check and the XCUITest driven by the Siri Remote. |
| `bun ci:wren:tv:android-tv` | `tools` `emulator` `build` `emulator_wait` `install` `e2e` | The Android SDK and its emulator | The 🎵 Build Wren Android TV job and its end to end job: the same `raven_tv` emulator (arm64), Wren on TV's Release APK and the Maestro flows the remote drives. It leaves the emulator running. |

<!-- /devices -->

## Builds with no device

These build what no device's command does, and stop there: nothing is installed or opened. Each is one Nx run whose build is cached, so it is restored while its sources are unchanged.

| Command | Nx target | Needs | What it makes |
| --- | --- | --- | --- |
| `bun ci:raven:fire-tv` | `@raven/vega:build:release` | The Vega SDK | Raven's release packages for Fire TV, one for each architecture. |
| `bun ci:raven:mac` | `@raven/desktop:make` | macOS, Xcode and `libs/raven/mpv/resources` | Raven's dmg for Mac. |
| `bun ci:wren:mac` | `@wren/desktop:make` | macOS and Xcode | Wren's dmg for Mac. |
| `bun ci:web` | `build` of `@raven/web`, `@raven/splash`, `@wren/web` and `@sparrow/web` | | Every web app's built site. |

The ✅ Checks job lives in `.github/workflows/pull-request-checks.yml`. The native build jobs are listed there too, one job each with no workflow called, every one on every pull request; their steps live in the actions under `.github/actions/`. The end to end jobs live in `.github/workflows/e2e-tests.yml` and nowhere else: it runs on every push to main, on the builds the merged pull request uploaded, and builds nothing.

## Options

- A device's command with no step runs every step in order, each through the command again; it reuses a simulator, an emulator or a fixture server already running. Name a step to run that one alone, with the job's environment: `bun ci:raven:ios build`. The steps shared by every device are `bun ci:app install`, `bun ci:app libraries`, `bun ci:app fixture` (the fixture server, in the foreground) and `bun ci:app fixture_wait`.
- A device's command asks Nx for a pass of its flows on exactly what is checked out before anything else (`tooling/ci/hasPass.ts`). When there is one it replays in seconds, with nothing built, booted or installed.
- `ci:docker` runs `format:check`, `typecheck`, `spellcheck`, `lint`, `test`, `dead-code`, `dead-css`, `test:screens` and `build` in that order, stopping at the first failure. Name steps to run only those: `bun ci:docker -- test lint`.
- `ci:docker` runs on arm64 by default. `PLATFORM=linux/amd64 bun ci:docker` matches CI's x86_64, slowly, under emulation.

`bun raven:web:lighthouse` and `bun wren:web:lighthouse` run the 🔦 Lighthouse Raven web and 🔦 Lighthouse Wren web checks, as those jobs do: each is its app's `lighthouse` Nx target, which the Nx remote cache keeps, so a run is restored while the app and the server are unchanged. Both start the server's Lighthouse fixture on its one port, so run them one after the other. `bun splash:lighthouse` and `bun sparrow:web:lighthouse` run the 🔦 Lighthouse maester.tv and 🔦 Lighthouse Sparrow web checks the same way, with no fixture.

`bun axe` runs every accessibility check. The ones that read a web page are axe-core in Chrome, and the ♿ axe-core job runs them (`axe:ci`): the web apps, both desktop apps' pages, maester.tv, `@raven/ui`'s components, the emails and the live pages. `bun native:axe` runs the rest, as the 🗣️ Screen reader job does: every screen the React Native apps' tests draw, and the components they share, read as VoiceOver and TalkBack read them.

`bun web:e2e` runs the 🌐 E2E Raven web job the same way, though its name has no `ci:` prefix: Playwright drives the web app against a fixture server. `bun wren:web:e2e` runs the 🎵 E2E Wren web job, Wren on the web against a fixture server of its own, on its own port, so the two can run at once. Each needs Chrome and ffmpeg. Raven's is a standard check of a pull request, and runs again on main; Wren's suites are off in CI for now (`docs/ci-jobs.md`).

`bun splash:e2e` runs the 🏠 E2E maester.tv job: Playwright drives the built site, which needs Chrome and no server. `bun wren:desktop:e2e` runs the 🎵 E2E Wren Mac desktop job, Playwright driving Wren for Mac against a fixture server of its own; it needs macOS and ffmpeg, and no other Wren running, since the app's port is fixed. The 🎬 E2E Raven Windows desktop job (`bun desktop:e2e:windows`) runs on Windows alone.

`bun e2e` (`scripts/run_all_e2e.sh`, the `run-all-e2e` skill) runs every end to end suite this system can, one after another: every suite but the Windows desktop's on a Mac, that one on Windows. A suite that already passed with nothing changed since replays from Nx's cache in seconds. It keeps going past a failure, tries a failed suite once more, keeps each suite's output in a log of its own and ends with a table. It needs everything each of them needs.

[All commands](commands.md) lists every root script.
