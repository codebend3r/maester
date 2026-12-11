<!-- Written by scripts/help.py --markdown from its GROUPS; edit them, never this file. -->

# Commands

Every script in the root `package.json`, grouped. Run any of them from the repo root with `bun <command>` (`build`, `help` and `test` need `bun run`, since Bun has commands of its own by those names); `bun run help` prints the same list in the terminal, and [Pull request checks, locally](ci-commands.md) explains the `ci:*` commands. The Needs column names what a command needs beyond Bun, uv and ffmpeg.

## Everyday checks

What to run before a push; the pre-push hook runs the same checks.

| Command           | What it does                                                                                                                                                    | Needs |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `verify`          | Every check at once: spelling, one command per script, dead code and CSS, lint, format, typecheck, unit and screen tests, every build, Lighthouse and axe-core. |       |
| `verify:uncached` | verify, ignoring Nx's cache, after a toolchain change.                                                                                                          |       |
| `verify:push`     | What the pre-push hook runs: verify without dead code, dead CSS, Lighthouse and axe-core, in one Nx run.                                                        |       |
| `affected`        | The repo-wide checks, then lint, format, typecheck, tests and builds only for the projects your branch changed.                                                 |       |
| `affected:tasks`  | The per-project half of affected, without the repo-wide checks.                                                                                                 |       |
| `build`           | Builds every project.                                                                                                                                           |       |
| `test`            | Every project's unit tests.                                                                                                                                     |       |
| `test:screens`    | The device app's render tests under jest-expo.                                                                                                                  |       |
| `typecheck`       | Typechecks every TypeScript project.                                                                                                                            |       |

## Lint and format

Style and static checks across Python, TypeScript and SCSS.

| Command        | What it does                                                          | Needs |
| -------------- | --------------------------------------------------------------------- | ----- |
| `lint`         | Lints Python (ruff), TypeScript (oxlint) and SCSS (gale).             |       |
| `lint:py`      | Lints the Python with Sparrow's pinned ruff.                          |       |
| `lint:ts`      | Lints the TypeScript with oxlint.                                     |       |
| `lint:css`     | Lints the SCSS with gale.                                             |       |
| `lint:fix`     | Fixes what the three linters can fix on their own.                    |       |
| `format`       | Formats every project (oxfmt, ruff format).                           |       |
| `format:check` | Fails on any file the formatters would change.                        |       |
| `lint-staged`  | Lints and formats only the staged files, as the pre-commit hook does. |       |

## Repo rules

Workspace-wide checks for rules no linter covers.

| Command                  | What it does                                                                                           | Needs       |
| ------------------------ | ------------------------------------------------------------------------------------------------------ | ----------- |
| `spellcheck`             | Spellchecks the repo with typos.                                                                       |             |
| `one-command-per-script` | Fails on a package.json script chained with &&, \|\| or ;.                                             |             |
| `dead-code`              | Finds unused exports, files and dependencies with knip.                                                |             |
| `dead-css`               | Finds SCSS module classes no component reads.                                                          |             |
| `claude-audit`           | Has Claude Code read your unpushed commits against the CLAUDE.md files for the rules no linter checks. | Claude Code |
| `graph`                  | Opens Nx's interactive project graph in the browser.                                                   |             |

## Dev servers

Run a product locally; each reads the .env beside its compose file.

| Command                | What it does                                                                                                                     | Needs  |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `dev:raven`            | Raven's server, shared UI and web app, with hot reload.                                                                          |        |
| `dev:raven:prod`       | Raven's web app and UI against the live server on Vhagar, with no local server.                                                  |        |
| `dev:raven:vhagar`     | Raven's web app and UI against Vhagar over the home network, playing straight from it. The fastest way to load and play at home. | Vhagar |
| `dev:raven:db`         | Replaces the local Raven database with a copy of Vhagar's, paths rewritten to this Mac's mounts. Stop the dev server first.      | Vhagar |
| `dev:raven:splash`     | Raven's splash page (maester.tv) with hot reload.                                                                                |        |
| `web:build`            | Builds Raven's web app, as Netlify and the desktop app ship it.                                                                  |        |
| `build:raven:splash`   | Builds Raven's splash page.                                                                                                      |        |
| `preview:raven:splash` | Serves the built splash page, as Netlify would.                                                                                  |        |
| `dev:wren:web`         | Raven's server and Wren on the web, with hot reload.                                                                             |        |
| `build:wren:web`       | Builds Wren on the web, as Netlify does.                                                                                         |        |
| `dev:sparrow`          | Sparrow's API and chat page.                                                                                                     |        |
| `sandbox:sparrow`      | Sparrow's sandbox for testing its answers.                                                                                       |        |

## Raven device app

Expo on react-native-tvos: iPhone, iPad, Apple TV and Android TV.

| Command                   | What it does                                                                          | Needs       |
| ------------------------- | ------------------------------------------------------------------------------------- | ----------- |
| `app:start`               | Starts Metro for a dev client.                                                        | watchman    |
| `app:server`              | Raven's dev server, for the app to talk to.                                           |             |
| `app:dev:ios`             | A Debug build on the iPhone simulator, against Metro.                                 | Xcode       |
| `app:dev:ipad`            | A Debug build on the iPad simulator, against Metro.                                   | Xcode       |
| `app:dev:tvos`            | A Debug build on the Apple TV simulator, against Metro.                               | Xcode       |
| `app:prebuild:ios`        | Generates the iPhone and iPad native project and its pods.                            | Xcode       |
| `app:prebuild:tvos`       | Generates the Apple TV native project and its pods.                                   | Xcode       |
| `app:prebuild:android-tv` | Generates the Android TV native project.                                              | Android SDK |
| `app:prebuild:android`    | Generates the Android phone native project.                                           | Android SDK |
| `app:build:ios`           | A Release build for the iPhone simulator.                                             | Xcode       |
| `app:build:tvos`          | A Release build for the Apple TV simulator.                                           | Xcode       |
| `app:build:android-tv`    | A Release APK for Android TV, to install on the emulator or a TV.                     | Android SDK |
| `app:build:android`       | A Release APK for Android phones, to install on the emulator or a phone.              | Android SDK |
| `app:deploy:ios`          | Builds the signed Release and puts it on every paired iPhone and iPad.                | Xcode       |
| `wren:deploy:ios`         | Builds Wren's signed Release and puts it on every paired iPhone and iPad.             | Xcode       |
| `wren:testflight:ios`     | Archives Wren for the iPhone and iPad and uploads it to TestFlight.                   | Xcode       |
| `wren:play:android`       | A signed App Bundle of Wren for Android phones for Google Play, under the upload key. | Android SDK |
| `wren:build:android`      | Wren's Release APK for Android phones.                                                | Android SDK |
| `wren:e2e`                | Wren's Maestro flows on the iPhone simulator, against the fixture server.             | Maestro     |
| `wren:e2e:ipad`           | The same flows on an iPad simulator, a target of their own.                           | Maestro     |
| `wren:e2e:android`        | Wren's Maestro flows on the Android phone emulator ANDROID_SERIAL names.              | emulator    |
| `deploy:devices`          | Puts Raven and Wren on both TVs and on every paired iPhone and iPad.                  | Xcode       |
| `app:deploy:tvos`         | Builds the signed Release and puts it on the paired Apple TV.                         | Xcode       |
| `app:testflight:ios`      | Archives the iPhone and iPad app and uploads it to TestFlight.                        | Xcode       |
| `app:testflight:tvos`     | Archives the Apple TV app and uploads it to TestFlight.                               | Xcode       |
| `app:play:android`        | A signed App Bundle of the phone app for Google Play, under the upload key.           | Android SDK |
| `app:play:android-tv`     | A signed App Bundle of the Android TV app for Google Play, under the upload key.      | Android SDK |
| `app:play:upload-key`     | Makes Google Play's upload key once and keeps its password in the Keychain.           | Android SDK |
| `app:deploy:android-tv`   | Builds the Release APK and puts it on the Android TV over adb, found over mDNS.       | Android SDK |
| `app:deploy:android`      | Builds the Release APK and puts it on the Android phone or emulator adb sees.         | Android SDK |
| `app:deploy:tvs`          | Puts the checked-out app on the Android TV, then on the Apple TV.                     | Xcode       |
| `app:e2e`                 | The Maestro flows on the iPhone simulator, against the fixture server.                | Maestro     |
| `app:e2e:ipad`            | The touch Maestro flows on an iPad simulator, a target of their own.                  | Maestro     |
| `app:e2e:tvos`            | The Siri Remote XCUITest on the Apple TV simulator.                                   | Xcode       |
| `app:e2e:android-tv`      | The Maestro flows on the Android TV emulator, driven by the remote.                   | emulator    |
| `app:e2e:android`         | The touch Maestro flows on the Android phone emulator ANDROID_SERIAL names.           | emulator    |

## Wren on TV

Expo on react-native-tvos: Wren, Raven's music app, on Apple TV and Android TV.

| Command                     | What it does                                                                      | Needs       |
| --------------------------- | --------------------------------------------------------------------------------- | ----------- |
| `wren:tv:dev:tvos`          | Wren on TV's development build on the wren-tv Apple TV simulator, against Metro.  | Xcode       |
| `wren:tv:dev:android-tv`    | Wren on TV's development build on the Android TV emulator or TV adb sees.         | Android SDK |
| `wren:tv:build:tvos`        | The Release build for the Apple TV simulator, with a brief log.                   | Xcode       |
| `wren:tv:build:android-tv`  | The Release APK for Android TV.                                                   | Android SDK |
| `wren:tv:deploy:tvos`       | Builds the signed Release and puts it on the paired Apple TV.                     | Xcode       |
| `wren:tv:deploy:android-tv` | Builds the Release APK and puts it on the Android TV over adb, found over mDNS.   | Android SDK |
| `wren:tv:testflight:tvos`   | Archives Wren for the Apple TV and uploads it to TestFlight.                      | Xcode       |
| `wren:tv:play:android-tv`   | A signed App Bundle of Wren for Android TV for Google Play, under the upload key. | Android SDK |
| `wren:tv:deploy:tvs`        | Puts the checked-out Wren on TV on the Android TV, then on the Apple TV.          | Xcode       |
| `wren:tv:e2e:tvos`          | The Siri Remote XCUITest on the Apple TV simulator.                               | Xcode       |
| `wren:tv:e2e:android-tv`    | The remote's Maestro flows on the Android TV emulator.                            | emulator    |

## Wren for Mac

Wren's web app in an Electron window on macOS.

| Command               | What it does                                                                              | Needs          |
| --------------------- | ----------------------------------------------------------------------------------------- | -------------- |
| `wren:desktop:dev`    | Wren for Mac unpackaged, on the web app's build.                                          | macOS          |
| `wren:desktop:build`  | Builds Wren for Mac's main process and the web app.                                       |                |
| `wren:desktop:make`   | Packages Wren for Mac: the dmg and zip.                                                   | macOS          |
| `wren:desktop:e2e`    | The 🎵 E2E Wren Mac desktop job: Playwright drives Wren for Mac against a fixture server. | macOS + ffmpeg |
| `wren:desktop:deploy` | Replaces /Applications/Wren.app with what wren:desktop:make packaged, and opens it.       | macOS          |

## Raven desktop

The Electron app on macOS and Windows, with libmpv.

| Command                  | What it does                                                                                                 | Needs            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------ | ---------------- |
| `desktop:dev`            | Raven in Electron with the web app's dev build.                                                              | macOS            |
| `desktop:build`          | Builds Raven's main process, preload and web app.                                                            |                  |
| `desktop:test:native`    | The libmpv player's native tests.                                                                            | macOS            |
| `desktop:e2e`            | Playwright drives the real pages against a fixture server.                                                   | macOS            |
| `desktop:e2e:windows`    | The same suite on Windows, with the specs only Windows has.                                                  | Windows + ffmpeg |
| `desktop:make`           | Packages Raven: the dmg and zip, or Squirrel's installer on Windows.                                         |                  |
| `desktop:audit:bundle`   | Checks the packaged engine's binaries and their imports.                                                     |                  |
| `desktop:smoke:packaged` | Launches the packaged app and checks it starts and quits. Uses your own ~/Library/Application Support/raven. | macOS            |
| `desktop:deploy`         | Replaces /Applications/Raven.app with what desktop:make packaged, and opens it.                              | macOS            |
| `desktop:release:assets` | Names and gathers the release's files for upload.                                                            |                  |
| `mpv:native`             | Builds the pinned libmpv and the addon, then runs its audit and native tests.                                | macOS + Xcode    |
| `mpv:native:windows`     | The Windows addon's audit and native tests against the pinned libmpv DLL.                                    | Windows          |

## Pull request checks, locally

Each runs one CI job from pull-request-checks.yml or e2e-tests.yml on this machine.

| Command                               | What it does                                                                                                                        | Needs                       |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `ci:docker`                           | The ✅ Checks job inside an Ubuntu 24.04 container.                                                                                 | Docker                      |
| `ci:raven:ios`                        | The 🎬 Build Raven iPhone job and its end to end job: every ci:raven:ios step below, in order.                                      | macOS + Xcode               |
| `ci:raven:ios:tools`                  | Its tools: Homebrew's, Maestro and the iOS simulator runtime.                                                                       | macOS + Xcode               |
| `ci:raven:ios:simulator`              | Boots the raven-phone iPhone simulator, making it when there is none.                                                               | macOS + Xcode               |
| `ci:raven:ios:build`                  | The fixture's Release build for the iPhone simulator.                                                                               | macOS + Xcode               |
| `ci:raven:ios:pods`                   | Checks the build's pod install finished.                                                                                            | macOS + Xcode               |
| `ci:raven:ios:install`                | Installs the build on the iPhone simulator.                                                                                         | macOS + Xcode               |
| `ci:raven:ios:e2e`                    | The touch Maestro flows on the iPhone simulator.                                                                                    | macOS + Xcode               |
| `ci:raven:tvos`                       | The 🎬 Build Raven Apple TV job and its end to end job.                                                                             | macOS + Xcode               |
| `ci:raven:tvos:build`                 | The Apple TV job's Release build for the simulator, with a brief log.                                                               | macOS + Xcode               |
| `ci:raven:android-tv`                 | The 🎬 Build Raven Android TV job and its end to end job: every ci:raven:android-tv step below, in order.                           | Android SDK                 |
| `ci:raven:android-tv:tools`           | Its tools: Android Studio, the SDK, the TV system image and Maestro.                                                                | Android SDK                 |
| `ci:raven:android-tv:emulator`        | Starts the raven_tv emulator, making it when there is none.                                                                         | Android SDK                 |
| `ci:raven:android-tv:build`           | The fixture's Release APK for the emulator.                                                                                         | Android SDK                 |
| `ci:raven:android-tv:emulator:wait`   | Waits for the emulator to boot and turns its animations off.                                                                        | Android SDK                 |
| `ci:raven:android-tv:install`         | Installs the APK on the emulator.                                                                                                   | Android SDK                 |
| `ci:raven:android-tv:e2e`             | The remote's Maestro flows on the emulator.                                                                                         | Android SDK                 |
| `ci:raven:android`                    | The 🎬 Build Raven Android phone job and its end to end job: every ci:raven:android step below, in order.                           | Android SDK                 |
| `ci:raven:android:tools`              | Its tools: Android Studio, the SDK, the phone system image and Maestro.                                                             | Android SDK                 |
| `ci:raven:android:emulator`           | Starts the raven_phone emulator, making it when there is none.                                                                      | Android SDK                 |
| `ci:raven:android:build`              | The fixture's Release APK for the phone emulator.                                                                                   | Android SDK                 |
| `ci:raven:android:emulator:wait`      | Waits for the phone emulator to boot and turns its animations off.                                                                  | Android SDK                 |
| `ci:raven:android:install`            | Installs the APK on the phone emulator.                                                                                             | Android SDK                 |
| `ci:raven:android:e2e`                | The touch Maestro flows on the phone emulator.                                                                                      | Android SDK                 |
| `ci:app:install`                      | The device app jobs' bun install.                                                                                                   |                             |
| `ci:app:libraries`                    | Builds the libraries the fixture server and the device app read.                                                                    |                             |
| `ci:app:fixture`                      | The device app jobs' fixture server on :8490, in the foreground.                                                                    | ffmpeg                      |
| `ci:app:fixture:wait`                 | Waits up to three minutes for the fixture server to answer.                                                                         |                             |
| `ci:raven:ipad`                       | The 🎬 E2E Raven iPad job: the iPhone job's build on an iPad simulator, every step in order.                                        | macOS + Xcode               |
| `ci:raven:ipad:simulator`             | Boots the iPad simulator, making it when there is none.                                                                             | macOS + Xcode               |
| `ci:raven:ipad:install`               | Installs the build on the iPad simulator.                                                                                           | macOS + Xcode               |
| `ci:raven:ipad:e2e`                   | The touch Maestro flows on the iPad simulator.                                                                                      | macOS + Xcode               |
| `ci:wren:ios`                         | The 🎵 Build Wren iPhone job and its end to end job.                                                                                | macOS + Xcode               |
| `ci:wren:ipad`                        | The 🎵 E2E Wren iPad job: the iPhone job's build and flows on an iPad simulator.                                                    | macOS + Xcode               |
| `ci:wren:android`                     | The 🎵 Build Wren Android job and its end to end job: every ci:wren:android step below, in order.                                   | Android SDK                 |
| `ci:wren:android:tools`               | Its tools: Android Studio, the SDK, the phone system image and Maestro.                                                             | Android SDK                 |
| `ci:wren:android:emulator`            | Starts the wren_phone emulator, making it when there is none.                                                                       | Android SDK                 |
| `ci:wren:android:build`               | The fixture's Wren Release APK for the phone emulator.                                                                              | Android SDK                 |
| `ci:wren:android:emulator:wait`       | Waits for the phone emulator to boot and turns its animations off.                                                                  | Android SDK                 |
| `ci:wren:android:install`             | Installs Wren's APK on the phone emulator.                                                                                          | Android SDK                 |
| `ci:wren:android:e2e`                 | Wren's Maestro flows on the phone emulator.                                                                                         | Android SDK                 |
| `ci:wren:tv:tvos`                     | The 🎵 Build Wren Apple TV job and its end to end job.                                                                              | macOS + Xcode               |
| `ci:wren:tv:tvos:build`               | The Wren Apple TV job's Release build for the simulator.                                                                            | macOS + Xcode               |
| `ci:wren:tv:android-tv`               | The 🎵 Build Wren Android TV job and its end to end job: every step below, in order.                                                | Android SDK                 |
| `ci:wren:tv:android-tv:tools`         | Its tools: Android Studio, the SDK, the TV system image and Maestro.                                                                | Android SDK                 |
| `ci:wren:tv:android-tv:emulator`      | Starts the raven_tv emulator, making it when there is none.                                                                         | Android SDK                 |
| `ci:wren:tv:android-tv:build`         | The fixture's Wren on TV Release APK for the emulator.                                                                              | Android SDK                 |
| `ci:wren:tv:android-tv:emulator:wait` | Waits for the emulator to boot and turns its animations off.                                                                        | Android SDK                 |
| `ci:wren:tv:android-tv:install`       | Installs Wren on TV's APK on the emulator.                                                                                          | Android SDK                 |
| `ci:wren:tv:android-tv:e2e`           | Wren on TV's Maestro flows on the emulator.                                                                                         | Android SDK                 |
| `ci:desktop:e2e`                      | The 🎬 E2E Raven Mac desktop job.                                                                                                   | macOS                       |
| `web:e2e`                             | The 🌐 E2E Raven web job: Playwright drives the web app against a fixture server.                                                   | Chrome + ffmpeg             |
| `wren:web:e2e`                        | The 🎵 E2E Wren web job: Playwright drives Wren on the web against a fixture server.                                                | Chrome + ffmpeg             |
| `splash:e2e`                          | The 🏠 E2E maester.tv job: Playwright drives the built site, with no server.                                                        | Chrome                      |
| `lighthouse`                          | Lighthouse on both web apps, one after the other, against their floors.                                                             | Chrome + ffmpeg             |
| `raven:web:lighthouse`                | The 🔦 Lighthouse Raven web job: Raven's web app against its floors, Nx cached.                                                     | Chrome + ffmpeg             |
| `wren:web:lighthouse`                 | The 🔦 Lighthouse Wren web job: Wren on the web against its floors, Nx cached.                                                      | Chrome + ffmpeg             |
| `axe`                                 | axe-core over both web apps' pages, locally: fails on any WCAG 2.2 A or AA violation.                                               | Chrome + ffmpeg             |
| `axe:ci`                              | The ♿ axe-core job: the same scan with GitHub annotations and an HTML report.                                                      | Chrome + ffmpeg             |
| `e2e`                                 | Every end to end suite this system can run, past Nx's cache, through all failures, with a table at the end (the run-all-e2e skill). | macOS + Xcode + Android SDK |

## Help

This list.

| Command | What it does                                     | Needs |
| ------- | ------------------------------------------------ | ----- |
| `help`  | Lists every command, grouped, with what it does. |       |
