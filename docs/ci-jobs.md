# CI jobs: run times and Nx caching

How long each GitHub Actions job runs, slowest first, and whether Nx can restore its work from the remote cache (on Balerion, `scripts/nx-cache/README.md`) instead of running it.

The times are a snapshot: the 150 most recent completed workflow runs, 15 to 21 November 2026, counting successful jobs only, from the job's start to its end (time spent waiting for a runner is left out). Measure again before leaning on a number; the release and cache jobs have only 2 to 8 runs each, and Wren's two jobs one each.

The "Nx cached" column describes the configuration as it stands in the repo, not what those 150 runs did: several rows were made cacheable after the measurement, so their times predate the cache.

Rows 1, 2, 3 and 6 were measured with each job building the app and running its flows in one. The flows run in an end to end job of their own (see below), so each of those times spans two jobs: the build job (🏗️ Build and the device) and its end to end job (🎬 E2E and the device). Every row carries its job's current name; rows 1, 2, 5, 6, 20 and 22 are now steps of the three Mac jobs below, which keep those names. The end to end jobs have no measured run, so they have no row; the last table below lists them.

| # | Job | Workflow | Avg | Fastest | Slowest | Runs | Nx cached | What Nx restores |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 🎵 Build Wren iPhone | PR checks | 32m 41s | 32m 41s | 32m 41s | 1 | Yes | The simulator build; the flows' pass, in its end to end job |
| 2 | 🎬 Build Raven iPhone | PR checks | 25m 59s | 8m 14s | 43m 06s | 57 | Yes | The simulator build; the flows' pass, in its end to end job |
| 3 | 🎬 Build Raven Android TV | PR checks | 20m 14s | 14m 45s | 24m 34s | 57 | Yes | The APK; the flows' pass, in its end to end job |
| 4 | 🖥️ Build Raven for macOS arm64 | Desktop release | 19m 04s | 18m 14s | 19m 54s | 2 | Partly | The libmpv source build; the app is always made, signed, audited and smoke-tested afresh |
| 5 | 🎬 Build Raven Mac native | PR checks | 14m 48s | 1m 55s | 24m 46s | 72 | Mostly | The libmpv source build, the addon's audit and the native tests; the addon build always runs |
| 6 | 🎬 Build Raven Apple TV | PR checks | 12m 19s | 2m 50s | 22m 02s | 70 | Yes | The simulator build; the remote flow's pass, in its end to end job |
| 7 | 📺 Build and attach the Android TV APK | Android releases | 9m 37s | 8m 48s | 10m 27s | 2 | Reruns | The APK, on a rerun of the same tag; a new version always builds |
| 8 | 📱 iPhone and iPad caches | App build caches | 9m 25s | 4m 41s | 19m 51s | 8 | No | Nothing, on purpose (see below) |
| 9 | 🎵 Build Wren Android | PR checks | 9m 21s | 9m 21s | 9m 21s | 1 | Yes | The Release APK |
| 10 | 📺 Apple TV caches | App build caches | 9m 12s | 6m 24s | 14m 10s | 8 | No | Nothing, on purpose (see below) |
| 11 | 📺 Android TV caches | App build caches | 8m 16s | 7m 07s | 9m 17s | 8 | No | Nothing, on purpose (see below) |
| 12 | 🎬 Build Raven Android phone | PR checks | 5m 42s | 1m 36s | 8m 35s | 13 | Yes | The APK |
| 13 | 🪟 Build Raven for Windows x64 | Desktop release | 5m 04s | 4m 58s | 5m 11s | 2 | Partly | The libmpv fetch, the addon, the native tests and the app's build; not the installer |
| 14 | 🔦 Lighthouse Raven web | PR checks | 4m 13s | 0m 31s | 6m 19s | 66 | Yes | The pass, while the web app and the server are unchanged |
| 15 | 🎬 Build Raven Windows app | PR checks | 4m 07s | 2m 54s | 5m 36s | 76 | Partly | The app's build; not the installer, its audit or its smoke test |
| 16 | 🧠 Evals | Sparrow evals | 3m 05s | 2m 49s | 3m 29s | 7 | Nightly | The last pass, on the nightly run; a run from the Actions tab always runs |
| 17 | 🎬 E2E Raven Mac desktop | 🎬 E2E Tests | 3m 00s | 0m 35s | 6m 07s | 65 | Yes | The builds and the tests' pass |
| 18 | 🎬 Build Raven Windows native | PR checks | 2m 31s | 1m 48s | 4m 40s | 80 | Yes | The libmpv fetch, the addon, its audit and the native tests |
| 19 | 🧪 Unit tests | PR checks | 2m 07s | 0m 34s | 4m 34s | 71 | Yes | Each project's pass |
| 20 | 🎬 Build Raven Mac app | PR checks | 2m 05s | 1m 23s | 3m 15s | 67 | Partly | The app's build; not the packaged app, its audit or its smoke test |
| 21 | 🌐 E2E Raven web | 🎬 E2E Tests | 1m 30s | 0m 33s | 2m 40s | 67 | Yes | The pass, while the web app and the server are unchanged |
| 22 | 🧪 Test Raven Mac player | PR checks | 1m 17s | 0m 30s | 2m 06s | 67 | Yes | The tests' pass |
| 23 | 🗄️ Supabase | PR checks | 1m 11s | 0m 23s | 2m 01s | 76 | Yes | The Edge Function checks, and the database tests and lint with the stack they start |
| 24 | 📸 Screen tests | 🎬 E2E Tests | 1m 06s | 0m 20s | 2m 13s | 73 | Yes | Each project's pass |
| 25 | 🩺 Raven build and health check | PR checks, main smoke test | 1m 00s | 0m 45s | 1m 35s | 101 | Pull requests | Nothing in Nx; a pull request's image that passed on the same files is skipped through its pass in the Nx remote cache, and main's run always builds |
| 26 | 📦 Publish Raven | Main smoke test | 1m 00s | 0m 44s | 1m 37s | 25 | No | Nothing: an image publish, which runs no Nx task |

Every other job averages under a minute. Of those, the lint, format, type-check, spellcheck, dead code, dead CSS, repository rule and build jobs are Nx cached; the Sparrow smoke test and the version and release jobs run no Nx task.

## Where the end to end tests run

A pull request runs the two browser suites, 🌐 E2E Raven web and 🎵 E2E Wren web, as standard checks that ✅ Checks waits for, so a change that breaks one cannot merge; Nx restores each pass while its web app and the server are unchanged. No device suite runs on a pull request. A pull request's checks build each native app and upload the build as an artifact named for its head commit, so it hears back sooner; the push to main that merges it runs the suites (`e2e-tests.yml`, the only workflow that holds a device end to end job, which runs the browser suites again on the merged commit). There, 🔎 Select affected E2E tests (the `raven-native-select` action; a pull request selects nothing and builds every group) looks up the merged pull request's checks run whose ✅ Checks job passed (`scripts/find_pr_builds.sh`), however the rest of that run ended and plans each group once (`scripts/plan_native_builds.sh`): whether the push selected it, whether to build it, and which run holds its builds. The end to end jobs download the pull request's builds; main lists no build job and compiles nothing. A selected group with no build to find (a push with no pull request, an expired artifact, a group the pull request never built) fails its end to end job with a 🚫 No pull request build step that says so. An end to end failure therefore shows after the merge, on main, where it emails the pusher.

Every suite runs in a job of its own. The device app's and Wren's run after the job that builds the app, on a second runner: the build job uploads the build as an artifact (the simulator app, or the APK; the Apple TV's also uploads the Xcode project and the remote test target), and the end to end job downloads it, boots the simulator or emulator, starts the fixture server and runs the flows. It sets up through the same `raven-app-setup` action with `compiles: false`, which leaves out the CocoaPods, Gradle and ccache caches and the NDK. A failed build skips its end to end job.

The step times are from the same 150 runs, which ran the device app's and Wren's suites as a step of the build job, and the share is of that joined job. Wren's is from its one run.

| Suite                    | Job it runs in                               | Driven by                             | Nx target                   | Avg step | Share of the joined job |
| ------------------------ | -------------------------------------------- | ------------------------------------- | --------------------------- | -------- | ---------------- |
| Device app on Android TV | 🎬 E2E Raven Android TV, after 🎬 Build Raven Android TV | Maestro on an Android TV emulator     | `@raven/app:e2e:android-tv` | 11m 51s  | 59%              |
| Device app on iPhone     | 🎬 E2E Raven iPhone, after 🎬 Build Raven iPhone | Maestro on an iPhone simulator   | `@raven/app:e2e`            | 11m 41s  | 45%              |
| Raven on the desktop     | 🎬 E2E Raven Mac desktop (its own job)          | Playwright driving Electron           | `@raven/desktop:e2e`        | 2m 21s   | 78%              |
| Device app on Apple TV   | 🎬 E2E Raven Apple TV, after 🎬 Build Raven Apple TV | XCUITest on an Apple TV simulator  | `@raven/app:e2e:tvos`       | 1m 58s   | 16%              |
| Raven on the web         | 🌐 E2E Raven web (its own job)              | Playwright in Google Chrome           | `@raven/web:e2e:browser`    | 0m 47s   | 53%              |
| Wren on iPhone           | 🎵 E2E Wren iPhone, after 🎵 Build Wren iPhone | Maestro on an iPhone simulator        | `@wren/app:e2e`          | 4m 45s   | 15%              |
| Wren on the web          | 🎵 E2E Wren web (its own job)               | Playwright in Google Chrome           | `@wren/web:e2e:browser` | Not yet measured | Not yet measured |

- The Android TV step's time includes booting the emulator, since one action boots it and runs the flows.
- Wren's build jobs (🎵 Build Wren iPhone, 🎵 Build Wren Android, 🎵 Build Wren Apple TV and 🎵 Build Wren Android TV) run on every pull request, and its end to end jobs run on main whenever a push touches Wren. The iPhone and Android build jobs ran once in those runs; the TV ones have no measured run.
- 🎬 E2E Raven iPad and 🎵 E2E Wren iPad run the iPhone's flows on an iPad simulator, on the iPhone's build, each under a target of its own (`e2e:ipad`) so Nx never restores the iPhone's pass for them. 🎬 E2E Raven Android phone and 🎵 E2E Wren Android run on an Android phone emulator, whose snapshot main caches beside the TV's. 🎵 E2E Wren Apple TV and 🎵 E2E Wren Android TV run Wren on TV's remote flows (`@wren/tv:e2e:tvos`, `@wren/tv:e2e:android-tv`) on the builds of 🎵 Build Wren Apple TV and 🎵 Build Wren Android TV. 🎬 E2E Raven Windows desktop runs the desktop's suite on the libmpv and the addon the pull request's 🎬 Build Raven Windows native job uploaded. 🎵 E2E Wren Mac desktop and 🏠 E2E maester.tv need no build from a pull request and run on every push; a pull request runs 🏠 E2E maester.tv too, as a standard check. None of these has a measured time yet.
- 🎵 E2E Wren web was added after those 150 runs, so it has no times here yet. It runs on every pull request and every push to main, as 🌐 E2E Raven web does, and Nx restores its pass while Wren on the web, its libraries and the server are unchanged.

The PR checks run one matrix, `standard-checks`: each check, the build of every project and the two web apps' Lighthouse runs (🔦 Lighthouse Raven web, 🔦 Lighthouse Wren web) and their axe-core scan (♿ axe-core), one target a runner, on every project and on every pull request, every one Nx cached. Linux and Windows each install the dependencies once, in 📦 Install Linux and 📦 Install Windows, and every other job on that OS restores that install from the cache (the `bun-install` action); a Mac job restores the install an earlier run saved, or makes it when the lockfile is new; a Windows job restores Bun's downloaded packages and installs from them, since the cache cannot keep the links a Windows install is made of. An install job only looks the lockfile's entry up (`prime`), so one an earlier run installed costs it neither a download nor, on Windows, an install. The jobs that need the pinned ffmpeg restore it from the cache too (the `install-ffmpeg` action). A failing check cancels the run, and the native builds wait for every check.

The native jobs have no matrix: each Android device is a build job in `pull-request-checks.yml` named for it (`build-android-phone`), each Apple device is a step of a Mac job (below), and each device with flows has an end to end job in `e2e-tests.yml` (`e2e-iphone`) that waits only for 🔎 Select affected E2E tests and downloads that build, so one slow device never holds another's flows. What a device needs is its `APP_*` variables; the builds share one action, and the end to end jobs share one list of steps.

GitHub runs few Macs at a time, and a job that waits too long for one is dropped, so a pull request asks for three, and none of them waits for another:

| Mac job | What it does, in order |
| --- | --- |
| 🎬 Build Raven and Wren iPhone | 🎬 Build Raven iPhone, 🎵 Build Wren iPhone |
| 🎬 Build Raven and Wren Apple TV | 🎬 Build Raven Apple TV, 🎵 Build Wren Apple TV |
| 🎬 Build Raven Mac | 🎬 Build Raven Mac native, 🎬 Build Raven Mac app, 🧪 Test Raven Mac player |

Each step keeps a 🔑 key of its own, so one that already passed on the same inputs hands over the earlier run's build while the others do their work. New Mac work for a pull request goes into one of these jobs, not a new one; `test_native_ci.py` holds the workflow to the three.

These end to end jobs, each on one pull request build, have no measured run yet:

| Job | Runs the build of | Nx cached | What Nx restores |
| --- | --- | --- | --- |
| 🎬 E2E Raven iPhone | 🎬 Build Raven iPhone | Yes | The flows' pass, while the app and the server are unchanged |
| 🎬 E2E Raven Android TV | 🎬 Build Raven Android TV | Yes | The flows' pass, while the app and the server are unchanged |
| 🎬 E2E Raven Apple TV | 🎬 Build Raven Apple TV | Yes | The remote flow's pass, while the app and the server are unchanged |
| 🎵 E2E Wren iPhone | 🎵 Build Wren iPhone | Yes | The flows' pass, while the app and the server are unchanged |

## What is not cached, and why

- **The app build caches (rows 8, 10 and 11, and Wren's legs, which have no times yet).** These jobs exist to compile on main and save ccache's, Gradle's and CocoaPods' caches for every pull request to restore, one leg for each app and platform a pull request builds, each saved under its app's own keys. A build restored from Nx would compile nothing and save empty caches, so they pass `--skip-nx-cache`. ccache reads paths under the checkout as relative, so an app with no cache of its own yet falls back to the other app's for the sources the two share.
- **Packaging (rows 4, 13, 15 and 20).** `make`, `audit:bundle`, `smoke:packaged` and `release:assets` are `cache: false`. The installer and the unpacked app beside it are hundreds of MB: storing and uploading Windows' `out/` to the remote cache ran past the 🎬 Build Raven Windows app job's 30 minutes, and Nx Cloud refused such entries before. Nothing would read one either, since each build bundles the native pieces another job hands over as an artifact, and a release must be signed and smoke-tested as built.
- **The addon build (row 5).** `build:native` writes the source receipt, which names the commit it built (`git rev-parse HEAD` and a `git archive` of the repository). Keyed on that commit, it would change the 🔑 key of 🎬 Build Raven Mac native on every commit, so the job could never be skipped; uncached, it takes about 11 seconds. Its audit, `audit:native`, is cached on the files the build leaves, and a release runs it with `--skipRemoteCache`, since a pull request's run can write the remote cache.
- **Uploads, deploys and servers.** `play:*`, `testflight:*`, `deploy*`, `db:*`, `serve:*` and `check:production` each do something a restore would skip. `test_native_ci.py` names every Nx target CI runs uncached, and fails on one more.

## What a cache hit needs

- **The cache answering.** A job reads and writes the remote cache only when its `env` carries `NX_CACHE_URL` and `NX_CACHE_TOKEN` and the `nx-remote-cache` step right after its checkout gets an answer from Balerion; that step is what hands the cache to Nx. Without either, the job runs everything, which is also what a fork's pull request does. `pull-request-checks.yml` and `e2e-tests.yml` set both once in their top-level `env`, so every job carries them, and `test_native_ci.py` fails when a job sets the token again or a job that runs Nx goes without the step.
- **Small outputs.** A cached target stores only what later steps read: the simulator app and the pod lockfiles for an Apple build, the `apk/release` folder for an Android one. Whole `Pods`, `DerivedData` or `android` folders are gigabytes and have failed to upload.
- **No link out of an output.** Nx refuses to restore an output holding a symlink that points outside it, and runs the task instead. The libmpv build copies MoltenVK's headers as files for that reason.
- **Honest inputs.** A target whose result depends on another project names that project's sources, as `e2e:browser` and `lighthouse` name the server's. A result that depends on an environment variable or a tool's version names it as an `env` or `runtime` input.
