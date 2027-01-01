<!-- Written by scripts/help.py --markdown from its GROUPS; edit them, never this file. -->

# Commands

Every script in the root `package.json`, grouped. Run any of them from the repo root with `bun <command>` (`build`, `help` and `test` need `bun run`, since Bun has commands of its own by those names); `bun run help` prints the same list in the terminal, and [Pull request checks, locally](ci-commands.md) explains the `ci:*` commands. The Needs column names what a command needs beyond Bun, uv and ffmpeg.

## Everyday checks

What to run before a push; the pre-push hook runs the same checks.

| Command        | What it does                                                                                                                                                    | Needs |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `verify`       | Every check at once: spelling, one command per script, dead code and CSS, lint, format, typecheck, unit and screen tests, every build, Lighthouse and axe-core. |       |
| `verify:push`  | What the pre-push hook runs: verify without dead code, dead CSS, Lighthouse and axe-core, in one Nx run.                                                        |       |
| `affected`     | One Nx run: the repo-wide checks, which every change affects, and lint, format, typecheck, tests and builds only for the projects your branch changed.          |       |
| `build`        | Builds every project.                                                                                                                                           |       |
| `test`         | Every project's unit tests.                                                                                                                                     |       |
| `test:screens` | The device app's render tests under jest-expo.                                                                                                                  |       |
| `typecheck`    | Typechecks every TypeScript project.                                                                                                                            |       |

## Lint and format

Style and static checks across Python, TypeScript and SCSS.

| Command        | What it does                                                          | Needs |
| -------------- | --------------------------------------------------------------------- | ----- |
| `lint`         | Lints Python (ruff), TypeScript (oxlint) and SCSS (gale).             |       |
| `lint:fix`     | Fixes what the three linters can fix on their own.                    |       |
| `format`       | Formats every project (oxfmt, ruff format).                           |       |
| `format:check` | Fails on any file the formatters would change.                        |       |
| `lint-staged`  | Lints and formats only the staged files, as the pre-commit hook does. |       |

## Repo rules

Workspace-wide checks for rules no linter covers.

| Command                  | What it does                                                                                           | Needs       |
| ------------------------ | ------------------------------------------------------------------------------------------------------ | ----------- |
| `spellcheck`             | Spellchecks every project, and the rest of the repo, with typos.                                       |             |
| `one-command-per-script` | Fails on a package.json script chained with &&, \|\| or ;.                                             |             |
| `dead-code`              | Finds unused exports, files and dependencies with knip.                                                |             |
| `dead-css`               | Finds SCSS module classes no component reads.                                                          |             |
| `claude-audit`           | Has Claude Code read your unpushed commits against the CLAUDE.md files for the rules no linter checks. | Claude Code |
| `graph`                  | Opens Nx's interactive project graph in the browser.                                                   |             |

## Dev servers

Run a product locally; each reads the .env beside its compose file.

| Command            | What it does                                                                                                                     | Needs  |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `dev:raven`        | Raven's server, shared UI and web app, with hot reload.                                                                          |        |
| `dev:raven:prod`   | Raven's web app and UI against the live server on Vhagar, with no local server.                                                  |        |
| `dev:raven:vhagar` | Raven's web app and UI against Vhagar over the home network, playing straight from it. The fastest way to load and play at home. | Vhagar |
| `dev:raven:db`     | Replaces the local Raven database with a copy of Vhagar's, paths rewritten to this Mac's mounts. Stop the dev server first.      | Vhagar |
| `dev:raven:splash` | Raven's splash page (maester.tv) with hot reload.                                                                                |        |
| `dev:wren:web`     | Raven's server and Wren on the web, with hot reload.                                                                             |        |
| `dev:sparrow`      | Sparrow's API and chat page.                                                                                                     |        |
| `sandbox:sparrow`  | Sparrow's sandbox for testing its answers.                                                                                       |        |

## Raven device app

Expo on react-native-tvos: iPhone, iPad, Apple TV and Android TV.

| Command                   | What it does                                                                    | Needs       |
| ------------------------- | ------------------------------------------------------------------------------- | ----------- |
| `raven:start`             | Starts Metro for a dev client.                                                  | watchman    |
| `raven:server`            | Raven's dev server, for the app to talk to.                                     |             |
| `raven:dev:ios`           | A Debug build on the iPhone simulator, against Metro.                           | Xcode       |
| `raven:dev:ipad`          | A Debug build on the iPad simulator, against Metro.                             | Xcode       |
| `raven:dev:tvos`          | A Debug build on the Apple TV simulator, against Metro.                         | Xcode       |
| `raven:deploy:ios`        | Builds the signed Release and puts it on every paired iPhone and iPad.          | Xcode       |
| `wren:deploy:ios`         | Builds Wren's signed Release and puts it on every paired iPhone and iPad.       | Xcode       |
| `deploy:devices`          | Puts Raven and Wren on both TVs and on every paired iPhone and iPad.            | Xcode       |
| `raven:deploy:tvos`       | Builds the signed Release and puts it on the paired Apple TV.                   | Xcode       |
| `raven:deploy:android-tv` | Builds the Release APK and puts it on the Android TV over adb, found over mDNS. | Android SDK |
| `raven:deploy:android`    | Builds the Release APK and puts it on the Android phone or emulator adb sees.   | Android SDK |
| `raven:deploy:tvs`        | Puts the checked-out app on the Android TV, then on the Apple TV.               | Xcode       |

## Wren on TV

Expo on react-native-tvos: Wren, Raven's music app, on Apple TV and Android TV.

| Command                     | What it does                                                                     | Needs       |
| --------------------------- | -------------------------------------------------------------------------------- | ----------- |
| `wren:tv:dev:tvos`          | Wren on TV's development build on the wren-tv Apple TV simulator, against Metro. | Xcode       |
| `wren:tv:dev:android-tv`    | Wren on TV's development build on the Android TV emulator or TV adb sees.        | Android SDK |
| `wren:tv:deploy:tvos`       | Builds the signed Release and puts it on the paired Apple TV.                    | Xcode       |
| `wren:tv:deploy:android-tv` | Builds the Release APK and puts it on the Android TV over adb, found over mDNS.  | Android SDK |
| `wren:tv:deploy:tvs`        | Puts the checked-out Wren on TV on the Android TV, then on the Apple TV.         | Xcode       |

## Wren for Mac

Wren's web app in an Electron window on macOS.

| Command               | What it does                                                                              | Needs          |
| --------------------- | ----------------------------------------------------------------------------------------- | -------------- |
| `wren:desktop:dev`    | Wren for Mac unpackaged, on the web app's build.                                          | macOS          |
| `wren:desktop:e2e`    | The 🎵 E2E Wren Mac desktop job: Playwright drives Wren for Mac against a fixture server. | macOS + ffmpeg |
| `wren:desktop:deploy` | Replaces /Applications/Wren.app with what @wren/desktop:make packaged, and opens it.      | macOS          |

## Raven desktop

The Electron app on macOS and Windows, with libmpv.

| Command               | What it does                                                                           | Needs            |
| --------------------- | -------------------------------------------------------------------------------------- | ---------------- |
| `desktop:dev`         | Raven in Electron with the web app's dev build.                                        | macOS            |
| `desktop:e2e:windows` | The same suite on Windows, with the specs only Windows has.                            | Windows + ffmpeg |
| `desktop:deploy`      | Replaces /Applications/Raven.app with what @raven/desktop:make packaged, and opens it. | macOS            |
| `mpv:native`          | Builds the pinned libmpv and the addon, then runs its audit and native tests.          | macOS + Xcode    |

## Pull request checks, locally

Each runs one CI job from pull-request-checks.yml or e2e-tests.yml on this machine.

| Command                      | What it does                                                                                                                                                                                                                                                           | Needs                       |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `ci:docker`                  | The ✅ Checks job inside an Ubuntu 24.04 container.                                                                                                                                                                                                                    | Docker                      |
| `ci:raven:ios`               | The 🎬 Build Raven iPhone and 🎬 E2E Raven iPhone jobs: the iPhone simulator, the Release build, the pods check and the Maestro flows.                                                                                                                                 | macOS + Xcode               |
| `ci:raven:ipad`              | The 🎬 E2E Raven iPad job: the iPhone's build on an iPad simulator, `raven-pad`, with the same touch flows under a target of their own, but those that play video.                                                                                                     | macOS + Xcode               |
| `ci:raven:ipad:player`       | The 🎬 E2E Raven iPad player job: the touch Maestro flows that play video, on the build of `ci:raven:ios` and an iPad simulator of their own, `raven-pad-player`.                                                                                                      | macOS + Xcode               |
| `ci:raven:tvos`              | The 🎬 Build Raven Apple TV and 🎬 E2E Raven Apple TV jobs: the Release build for the Apple TV simulator, the pods check and the XCUITest driven by the Siri Remote.                                                                                                   | macOS + Xcode               |
| `ci:raven:android-tv`        | The 🎬 Build Raven Android TV job and its end to end job: the Android TV emulator `raven_tv` (arm64), the Release APK and the Maestro flows the remote drives, but those that play video. It leaves the emulator running so the next run skips the boot.               | Android SDK                 |
| `ci:raven:android-tv:player` | The 🎬 E2E Raven Android TV player job: the Maestro flows the remote drives that play video, on the build and the emulator of `ci:raven:android-tv`.                                                                                                                   | Android SDK                 |
| `ci:raven:android`           | The 🎬 Build Raven Android phone job and its end to end job: the Android phone emulator `raven_phone` (arm64), the Release APK and the touch Maestro flows, but those that play video. It always drives that emulator, never an attached phone, and leaves it running. | Android SDK                 |
| `ci:raven:android:player`    | The 🎬 E2E Raven Android phone player job: the touch Maestro flows that play video, on the build and the emulator of `ci:raven:android`.                                                                                                                               | Android SDK                 |
| `ci:wren:ios`                | The 🎵 Build Wren iPhone and 🎵 E2E Wren iPhone jobs: the iPhone simulator `wren-phone`, Wren's Release build, the pods check and the Maestro flows.                                                                                                                   | macOS + Xcode               |
| `ci:wren:ipad`               | The 🎵 E2E Wren iPad job: the iPhone's build and flows on an iPad simulator, `wren-pad`.                                                                                                                                                                               | macOS + Xcode               |
| `ci:wren:android`            | The 🎵 Build Wren Android job and its end to end job: the Android phone emulator `wren_phone` (arm64), Wren's Release APK and its Maestro flows. It leaves the emulator running.                                                                                       | Android SDK                 |
| `ci:wren:tv:tvos`            | The 🎵 Build Wren Apple TV and 🎵 E2E Wren Apple TV jobs: Wren on TV's Release build for the Apple TV simulator, the pods check and the XCUITest driven by the Siri Remote.                                                                                            | macOS + Xcode               |
| `ci:wren:tv:android-tv`      | The 🎵 Build Wren Android TV job and its end to end job: the same `raven_tv` emulator (arm64), Wren on TV's Release APK and the Maestro flows the remote drives. It leaves the emulator running.                                                                       | Android SDK                 |
| `ci:app`                     | The steps every device job shares, by name: install, libraries, fixture (the fixture server, in the foreground) and fixture_wait.                                                                                                                                      |                             |
| `ci:raven:fire-tv`           | The 🎬 Build Raven Fire TV job's build: the release packages, one an architecture.                                                                                                                                                                                     | The Vega SDK                |
| `ci:raven:mac`               | The 🎬 Build Raven Mac job's package: Raven's dmg, never installed.                                                                                                                                                                                                    | macOS + Xcode               |
| `ci:wren:mac`                | The 🎵 Build Wren Mac job's package: Wren's dmg, never installed.                                                                                                                                                                                                      | macOS + Xcode               |
| `ci:web`                     | Builds every web app: Raven, Wren, maester.tv and Sparrow.                                                                                                                                                                                                             |                             |
| `ci:desktop:e2e`             | The 🎬 E2E Raven Mac desktop job.                                                                                                                                                                                                                                      | macOS                       |
| `web:e2e`                    | The 🌐 E2E Raven web job: Playwright drives the web app against a fixture server.                                                                                                                                                                                      | Chrome + ffmpeg             |
| `wren:web:e2e`               | The 🎵 E2E Wren web job: Playwright drives Wren on the web against a fixture server.                                                                                                                                                                                   | Chrome + ffmpeg             |
| `splash:e2e`                 | The 🏠 E2E maester.tv job: Playwright drives the built site, with no server.                                                                                                                                                                                           | Chrome                      |
| `lighthouse`                 | Lighthouse on every web app and on maester.tv, one after the other, against their floors.                                                                                                                                                                              | Chrome + ffmpeg             |
| `raven:web:lighthouse`       | The 🔦 Lighthouse Raven web job: Raven's web app against its floors, Nx cached.                                                                                                                                                                                        | Chrome + ffmpeg             |
| `wren:web:lighthouse`        | The 🔦 Lighthouse Wren web job: Wren on the web against its floors, Nx cached.                                                                                                                                                                                         | Chrome + ffmpeg             |
| `splash:lighthouse`          | The 🔦 Lighthouse maester.tv job: its built pages against their floors, Nx cached.                                                                                                                                                                                     | Chrome                      |
| `sparrow:web:lighthouse`     | The 🔦 Lighthouse Sparrow web job: Sparrow's chat against its floors, Nx cached.                                                                                                                                                                                       | Chrome                      |
| `native:axe`                 | The 🗣️ Screen reader job: what a screen reader is told of every React Native screen and shared component, Nx cached.                                                                                                                                                   |                             |
| `axe`                        | Every accessibility check, locally: axe-core over each web page of ours against WCAG 2.2 A and AA, and the screen reader checks of `native:axe`.                                                                                                                       | Chrome + ffmpeg             |
| `e2e`                        | Every end to end suite this system can run, through all failures, with a table at the end (the run-all-e2e skill).                                                                                                                                                     | macOS + Xcode + Android SDK |

## Help

This list.

| Command | What it does                                     | Needs |
| ------- | ------------------------------------------------ | ----- |
| `help`  | Lists every command, grouped, with what it does. |       |
