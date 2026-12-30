# CI jobs: run times and Nx caching

How long each GitHub Actions job runs, slowest first, and whether Nx can restore its work from the remote cache (on Balerion, `scripts/nx-cache/README.md`) instead of running it.

Rows 8 and 10, Apple's cache jobs, are gone: Codemagic keeps its own caches, and a GitHub Mac saves its compile's for the branch. The times are a snapshot: the 150 most recent completed workflow runs, 15 to 21 November 2026, counting successful jobs only, from the job's start to its end (time spent waiting for a runner is left out). Measure again before leaning on a number; the release and cache jobs have only 2 to 8 runs each, and Wren's two jobs one each.

The "Nx cached" column describes the configuration as it stands in the repo, not what those 150 runs did: several rows were made cacheable after the measurement, so their times predate the cache.

Rows 1, 2, 3 and 6 were measured with each job building the app and running its flows in one. The flows run in an end to end job of their own (see below), so each of those times spans two jobs: the build job (🏗️ Build and the device) and its end to end job (🎬 E2E and the device). Every row carries its job's or its step's current name; rows 5, 20 and 22 are the one job 🎬 Build Raven Mac, and rows 15 and 18 are the two steps of 🎬 Build Raven Windows. All of the Macs' times are GitHub's Macs'. A step's time leaves out what its job does once for them all, so it is a little under the row's. The end to end jobs have no measured run, so they have no row; the last table below lists them.

| # | Job | Workflow | Avg | Fastest | Slowest | Runs | Nx cached | What Nx restores |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 🎵 Build Wren iPhone | PR checks | 32m 41s | 32m 41s | 32m 41s | 1 | Yes | The simulator build; the flows' pass, in its end to end job |
| 2 | 🎬 Build Raven iPhone | PR checks | 25m 59s | 8m 14s | 43m 06s | 57 | Yes | The simulator build; the flows' pass, in its end to end job |
| 3 | 🎬 Build Raven Android TV | PR checks | 20m 14s | 14m 45s | 24m 34s | 57 | Yes | The APK; the flows' pass, in its end to end job |
| 4 | 🖥️ Build Raven for macOS arm64 | Desktop release | 19m 04s | 18m 14s | 19m 54s | 2 | Partly | The libmpv source build and the addon; the app is always made, signed, audited and smoke-tested afresh |
| 5 | 🎬 Build Raven Mac native | PR checks | 14m 48s | 1m 55s | 24m 46s | 72 | Yes | The libmpv source build, the addon, its audit and the native tests; the sources' receipt is always written |
| 6 | 🎬 Build Raven Apple TV | PR checks | 12m 19s | 2m 50s | 22m 02s | 70 | Yes | The simulator build; the remote flow's pass, in its end to end job |
| 7 | 📺 Build and attach the Android TV APK | Android releases | 9m 37s | 8m 48s | 10m 27s | 2 | Reruns | The APK, on a rerun of the same tag; a new version always builds |
| 9 | 🎵 Build Wren Android | PR checks | 9m 21s | 9m 21s | 9m 21s | 1 | Yes | The Release APK |
| 11 | 📺 Android TV caches | App build caches | 8m 16s | 7m 07s | 9m 17s | 8 | No | Nothing, on purpose (see below) |
| 12 | 🎬 Build Raven Android phone | PR checks | 5m 42s | 1m 36s | 8m 35s | 13 | Yes | The APK |
| 13 | 🪟 Build Raven for Windows x64 | Desktop release | 5m 04s | 4m 58s | 5m 11s | 2 | Partly | The libmpv fetch, the addon, the native tests and the app's build; not the installer |
| 14 | 🔦 Lighthouse Raven web | PR checks | 4m 13s | 0m 31s | 6m 19s | 66 | Yes | The pass, while the web app and the server are unchanged |
| 15 | 🎬 Build Raven Windows app | PR checks | 4m 07s | 2m 54s | 5m 36s | 76 | Mostly | The app's build and the installer; not the packaged app's audit or its smoke test |
| 16 | 🧠 Evals | Sparrow evals | 3m 05s | 2m 49s | 3m 29s | 7 | Nightly | The last pass, on the nightly run; a run from the Actions tab always runs |
| 17 | 🎬 E2E Raven Mac desktop | 🎬 E2E Tests | 3m 00s | 0m 35s | 6m 07s | 65 | Yes | The builds and the tests' pass |
| 18 | 🎬 Build Raven Windows native | PR checks | 2m 31s | 1m 48s | 4m 40s | 80 | Yes | The libmpv fetch, the addon, its audit and the native tests |
| 19 | 🧪 Unit tests | PR checks | 2m 07s | 0m 34s | 4m 34s | 71 | Yes | Each project's pass |
| 20 | 🎬 Build Raven Mac app | PR checks | 2m 05s | 1m 23s | 3m 15s | 67 | Mostly | The app's build, the dmg and the zip; not the packaged app's audit or its smoke test |
| 21 | 🌐 E2E Raven web | 🎬 E2E Tests | 1m 30s | 0m 33s | 2m 40s | 67 | Yes | The pass, while the web app and the server are unchanged |
| 22 | 🧪 Test Raven Mac player | PR checks | 1m 17s | 0m 30s | 2m 06s | 67 | Yes | The tests' pass |
| 23 | 🗄️ Supabase | PR checks | 1m 11s | 0m 23s | 2m 01s | 76 | Yes | The Edge Function checks, and the database tests and lint with the stack they start |
| 24 | 📸 Screen tests | 🎬 E2E Tests | 1m 06s | 0m 20s | 2m 13s | 73 | Yes | Each project's pass |
| 25 | 🩺 Raven build and health check | PR checks, main smoke test | 1m 00s | 0m 45s | 1m 35s | 101 | Pull requests | Nothing in Nx; a pull request's image that passed on the same files is skipped through its pass in the Nx remote cache, and main's run always builds |
| 26 | 📦 Publish Raven | Main smoke test | 1m 00s | 0m 44s | 1m 37s | 25 | No | Nothing: an image publish, which runs no Nx task |

Every other job averages under a minute. Of those, the lint, format, type-check, spellcheck, dead code, dead CSS, repository rule and build jobs are Nx cached; the Sparrow smoke test and the version and release jobs run no Nx task.

## Where the end to end tests run

A pull request runs the two browser suites, 🌐 E2E Raven web and 🎵 E2E Wren web, as standard checks that ✅ Checks waits for, so a change that breaks one cannot merge; Nx restores each pass while its web app and the server are unchanged. No device suite runs on a pull request. A pull request's checks build each native app and upload the build as an artifact named for its head commit, so it hears back sooner; the push to main that merges it runs the suites (`e2e-tests.yml`, the only workflow that holds a device end to end job, which runs the browser suites again on the merged commit). There, 🔎 Select affected E2E tests (the `raven-native-select` action; a pull request selects nothing and builds every group) looks up the merged pull request's checks run whose ✅ Checks job passed (`scripts/find_pr_builds.sh`), however the rest of that run ended and plans each group once (`scripts/plan_native_builds.sh`): whether the push selected it, whether to build it, and which run holds its builds. Every end to end job runs on the pull request's builds, a Mac's among them (see The Macs below); main lists no build job. A selected group with no build to find (a push with no pull request, an expired artifact, a group the pull request never built) fails its end to end job with a 🚫 No pull request build step that says so. An end to end failure therefore shows after the merge, on main, where it emails the pusher.

Every suite runs in a job of its own, a Mac's on the first free Mac (below). An Android device's runs after the job that builds the app, on another runner: the build job uploads the APK, and the end to end job downloads it, boots the emulator, starts the fixture server and runs the flows. It sets up through the same `raven-app-setup` action with `compiles: false`, which leaves out the Gradle and ccache caches and the NDK. A failed build skips its end to end job.

The step times are from the same 150 runs, which ran the device app's and Wren's suites as a step of the build job, and the share is of that joined job. Wren's is from its one run.

| Suite                    | Job it runs in                               | Driven by                             | Nx target                   | Avg step | Share of the joined job |
| ------------------------ | -------------------------------------------- | ------------------------------------- | --------------------------- | -------- | ---------------- |
| Device app on Android TV | 🎬 E2E Raven Android TV, after 🎬 Build Raven Android TV | Maestro on an Android TV emulator     | `@raven/app:e2e:android-tv` | 11m 51s  | 59%              |
| Device app on iPhone     | 🎬 E2E Raven iPhone (its own job) | Maestro on an iPhone simulator   | `@raven/app:e2e`            | 11m 41s  | 45%              |
| Raven on the desktop     | 🎬 E2E Raven Mac desktop (its own job) | Playwright driving Electron           | `@raven/desktop:e2e`        | 2m 21s   | 78%              |
| Device app on Apple TV   | 🎬 E2E Raven Apple TV (its own job) | XCUITest on an Apple TV simulator  | `@raven/app:e2e:tvos`       | 1m 58s   | 16%              |
| Raven on the web         | 🌐 E2E Raven web (its own job)              | Playwright in Google Chrome           | `@raven/web:e2e:browser`    | 0m 47s   | 53%              |
| Wren on iPhone           | 🎵 E2E Wren iPhone (its own job) | Maestro on an iPhone simulator        | `@wren/app:e2e`          | 4m 45s   | 15%              |
| Wren on the web          | 🎵 E2E Wren web (its own job)               | Playwright in Google Chrome           | `@wren/web:e2e:browser` | Not yet measured | Not yet measured |

- The Android TV step's time includes booting the emulator, since one action boots it and runs the flows.
- Wren's builds (🎵 Build Wren iPhone, 🎵 Build Wren Android, 🎵 Build Wren Apple TV and 🎵 Build Wren Android TV) run on every pull request, and its suites run on main whenever a push touches Wren. The iPhone and Android builds ran once in those runs; the TV ones have no measured run.
- 🎬 E2E Raven iPad and 🎵 E2E Wren iPad run the iPhone's flows on an iPad simulator, on the iPhone's build, each under a target of its own (`e2e:ipad`) so Nx never restores the iPhone's pass for them. 🎬 E2E Raven Android phone and 🎵 E2E Wren Android run on an Android phone emulator, whose snapshot main caches beside the TV's. 🎬 E2E Raven iPad player, 🎬 E2E Raven Android TV player and 🎬 E2E Raven Android phone player run the flows that play video, which those devices' other suites leave out: one simulator or emulator runs a flow at a time, and all of a device's flows together outlast a suite's limit. 🎵 E2E Wren Apple TV and 🎵 E2E Wren Android TV run Wren on TV's remote flows (`@wren/tv:e2e:tvos`, `@wren/tv:e2e:android-tv`) on the builds of 🎵 Build Wren Apple TV and 🎵 Build Wren Android TV. 🎬 E2E Raven Windows desktop runs the desktop's suite on the libmpv and the addon the pull request's 🎬 Build Raven Windows job uploaded. 🎵 E2E Wren Mac desktop and 🏠 E2E maester.tv need no build from a pull request and run on every push; a pull request runs 🏠 E2E maester.tv too, as a standard check. None of these has a measured time yet.
- 🎵 E2E Wren web was added after those 150 runs, so it has no times here yet. It runs on every pull request and every push to main, as 🌐 E2E Raven web does, and Nx restores its pass while Wren on the web, its libraries and the server are unchanged.

The PR checks run one matrix, `standard-checks`: each check and the two web apps' Lighthouse runs (🔦 Lighthouse Raven web, 🔦 Lighthouse Wren web) and their axe-core scan (♿ axe-core), one target a runner, on every project and on every pull request, every one Nx cached. Linux and Windows each install the dependencies once, in 📦 Install Linux and 📦 Install Windows, and every other job on that OS restores that install from the cache (the `bun-install` action); a Windows job restores Bun's downloaded packages and installs from them, since the cache cannot keep the links a Windows install is made of. An install job only looks the lockfile's entry up (`prime`), so one an earlier run installed costs it neither a download nor, on Windows, an install. The jobs that need the pinned ffmpeg restore it from the cache too (the `install-ffmpeg` action). A failing check cancels the run, and the native builds wait for every check. The build of every project, 🏗️ Build every project, is a job of its own beside them, so no native build waits for a build.

The native jobs have no matrix: each app has a build job of its own in `pull-request-checks.yml` for each Android device, named for it (`build-android-phone`, `build-wren-android-tv`), and each Android device has an end to end job in `e2e-tests.yml` (`e2e-android-tv`) that waits only for 🔎 Select affected E2E tests and downloads that build, so one slow device never holds another's flows. What a device needs is its job's `APP_*` variables; the builds share one action, and so do the suites.

**A Mac's job runs on Linux and waits for the first free Mac.** Codemagic's or GitHub's (see The Macs below). Only `mac-part.yml` has a job on a GitHub Mac, and `test_build_jobs.py` fails on any other.

**Every app is built by a job of its own, and no build job waits for another.** No job on GitHub builds two apps, no build job needs another build job, and no build matrix holds its legs back with `max-parallel`, in the PR checks, the releases and the cache jobs alike. A new app or a new platform is a new job; `test_build_jobs.py` fails on anything else. Each build job of a pull request needs only the standard checks, its platform's install and the 🔑 lookup:

| Platform | Raven | Wren |
| --- | --- | --- |
| iPhone and iPad | 🎬 Build Raven iPhone (its own job) | 🎵 Build Wren iPhone |
| Apple TV | 🎬 Build Raven Apple TV | 🎵 Build Wren Apple TV |
| Android TV | 🎬 Build Raven Android TV | 🎵 Build Wren Android TV |
| Android phones | 🎬 Build Raven Android phone | 🎵 Build Wren Android |
| Fire TV | 🎬 Build Raven Fire TV | |
| Mac | 🎬 Build Raven Mac | 🎵 Build Wren Mac |
| Windows | 🎬 Build Raven Windows | |

Raven's two desktop builds make the one app in parts, in order: its engine (libmpv and the addon), the app packaged with it and, on the Mac, the player's tests. Each part keeps a 🔑 key of its own, so one that already passed on the same inputs hands over the earlier run's work while the others do theirs.

These suites, each on one pull request build, have no measured run yet:

| Suite | Runs the build of | Nx cached | What Nx restores |
| --- | --- | --- | --- |
| 🎬 E2E Raven iPhone | 🎬 Build Raven iPhone | Yes | The flows' pass, while the app and the server are unchanged |
| 🎬 E2E Raven Android TV | 🎬 Build Raven Android TV | Yes | The flows' pass, while the app and the server are unchanged |
| 🎬 E2E Raven Apple TV | 🎬 Build Raven Apple TV | Yes | The remote flow's pass, while the app and the server are unchanged |
| 🎵 E2E Wren iPhone | 🎵 Build Wren iPhone | Yes | The flows' pass, while the app and the server are unchanged |

Two builds of a pull request are read by no job on main, and have no measured run yet. 🎵 Build Wren Mac packages Wren as the release does (main's 🎵 E2E Wren Mac desktop runs the app unpackaged, on the page Nx bundles). 🎬 Build Raven Fire TV installs Amazon's Vega SDK on Linux, about 1 GB to download, and makes the release packages; its flows need Amazon's virtual device, so they run only on a Mac. The SDK is installed afresh by each run that builds, since a copy of it would push the Android builds' caches out of the 10 GB GitHub keeps for the repository; a run that finds the build already made installs nothing.

## The Macs

Every Mac build and suite runs on whichever Mac is free first, [Codemagic](https://codemagic.io)'s or GitHub's, and Codemagic is asked first. `codemagic.yaml` has a workflow for each part, titled for what it does: `build-*` builds an app (🎬 Build Raven iPhone), `e2e-*` runs a suite (🎬 E2E Raven iPhone), and the releases have one for each app they sign or send to TestFlight.

```mermaid
flowchart TD
  A[A part's job on GitHub, on Linux] --> B[Asks Codemagic]
  B -->|a Mac within 40 seconds| C[Runs on Codemagic]
  B -->|in line, or takes no build| D[Asks GitHub for a Mac too]
  D --> E{Which hands out a Mac first?}
  E -->|Codemagic, or both at once| F[GitHub's run is canceled]
  E -->|GitHub| G[Codemagic's build is canceled]
  F --> C
  G --> H[Runs on GitHub's Mac]
```

| Workflow | Jobs | Macs |
| --- | --- | --- |
| `pull-request-checks.yml` | The six builds, at once | Either |
| `e2e-tests.yml` | The nine suites, those a push selects, at once | Either |
| `desktop-release.yml` | 🖥️ Build Raven for macOS arm64, 🎵 Build Wren for macOS arm64 | Codemagic's, which have the keys |
| `testflight-release.yml` | One for each app | Codemagic's, which have the keys |

- **Who starts a part.** Its job does, through the `mac-part` action and `scripts/macs.py`. No workflow in `codemagic.yaml` has a trigger, which would spend the minutes twice. A release starts its part at the tag.
- **How many run at once.** GitHub gives the account five Macs at a time. Codemagic's free plan and pay as you go give one; each more is bought there, and nothing here changes when one is.
- **On a GitHub Mac.** The part is a run of `mac-part.yml`, which runs the scripts `codemagic.yaml` holds (`scripts/github_mac.sh`), so a part is written once. It is a run of its own because GitHub cancels no job apart from its run, and one no Mac came for would hold the pull request's checks open.
- **Never on both.** The part starts on the Mac that comes first and leaves the other line. GitHub's line is looked at once a minute, so the two can overlap for that long.
- **A canceled check on the pull request.** Codemagic's GitHub app reports every build as a check of its own, which nothing in `codemagic.yaml` or its API turns off. When GitHub's Mac comes first, the build that left Codemagic's line stays there as canceled, beside the job of the same name that passed. ✅ Checks reads the jobs alone, so it blocks no merge.
- **Waiting.** A part stands in both lines for as long as its job lasts, 350 minutes. A job that runs out of time leaves both and fails; run it again, and what already passed is not done again. GitHub now and then drops a job no Mac came for, which is asked for again.
- **Out of minutes.** Codemagic answers 402 to a start, and GitHub's Macs run every build and suite until the free 250 minutes come back on the 1st or billing is on. A release has nowhere else to go and fails.
- **When a part fails.** The error names what failed and links to it. A part that failed never runs again on the other Mac. An iPhone's or iPad's flows run once more when Maestro itself died under them (`scripts/mac_flows.sh`).
- **What comes back.** A build packs a tar for each artifact (`scripts/mac_pack.sh`), which the job uploads to its own run.
- **120 minutes at most.** Codemagic stops a build there, and `mac-part.yml` does the same.
- **Forks.** A fork's pull request has no secret and may start no workflow, so it skips the Mac builds and ✅ Checks lets it. Main's Mac suites then have no build and fail.

**No suite builds an app.** It installs the build the merged pull request uploaded (`scripts/take_build.sh`) and runs the flows on it, as Android's do. When there is none, it fails before it takes a Mac. A GitHub Mac downloads the build from the pull request's run. Codemagic's has no token of GitHub's, so the job leaves it a copy in the Nx remote cache; while that cache is down, GitHub's Macs alone run the suites. The two desktop suites drive the app unpackaged: Raven's takes the engine the pull request built, and Nx bundles only the page and the main process.

The build is the pull request's own commit. When another pull request merged after the branch was cut, main holds changes that build does not, so a flow that tests one of them can fail. Rebase a pull request on main before merging it.

It needs these set up, once:

1. The API token from Codemagic's account settings, as the repository secret `CODEMAGIC_API_TOKEN` (`gh secret set CODEMAGIC_API_TOKEN`). Without it GitHub's Macs run every build and suite, and the releases fail.
2. Three variable groups in the app's environment variables on Codemagic, every value secret. The script asks for each by name:

| Group | Holds | Asked for by | Without it |
| --- | --- | --- | --- |
| `nx-cache` | `NX_CACHE_URL`, `NX_CACHE_TOKEN` | Every part | Each build compiles everything, the suites run on GitHub's Macs alone, and the job warns |
| `mac-signing` | `RAVEN_DEVELOPER_ID_P12` (the `.p12`, base64), `RAVEN_DEVELOPER_ID_P12_PASSWORD`, `RAVEN_NOTARY_KEY` (the `.p8`'s text), `RAVEN_NOTARY_KEY_ID`, `RAVEN_NOTARY_ISSUER_ID` | The desktop releases | The release fails before it starts |
| `app-store-connect` | `ASC_KEY` (the `.p8`'s text), `ASC_KEY_ID`, `ASC_KEY_ISSUER_ID` | The TestFlight uploads | The upload fails before it starts |

A `build-*` workflow can also be started by hand in Codemagic, under Start new build. An `e2e-*` one cannot, since its job names the build it tests: run 🎬 E2E Tests on the branch instead.

**One source for each setting.** A device's workflow runs its `ci:*` script, `scripts/mac_setup.sh` reads the pinned tools out of GitHub's actions, and `codemagic.yaml` alone names the Xcode. `scripts/tests/test_codemagic.py` fails when a device has no workflow, a suite builds an app, a workflow is on another Xcode or on another Node than GitHub's, a part has no job, or anything but a release reads a key.

**What Nx saves there.** Every part reads and fills the same remote cache as GitHub's jobs and a developer's Mac on the same Xcode: a build whose inputs are unchanged is restored, and a release restores libmpv, the addon and the libraries. A part whose 🔑 key already passed starts no build at all. The Macs' keys count only what a Mac's part runs (`codemagic.yaml`, `mac-part.yml`, the shell scripts and three actions, in `tooling/ci/jobKeys.ts`), so a change to an Android job or to a workflow spends none of their minutes.

## What is not cached, and why

- **The app build caches (row 11, and the other Android legs, which have no times yet).** These jobs exist to compile on main and save ccache's and Gradle's caches for every pull request to restore, one leg for each app and Android platform a pull request builds, each saved under its app's own keys. A build restored from Nx would compile nothing and leave them nothing to save, so they run the app's build script itself, not its Nx target. ccache reads paths under the checkout as relative, so an app with no cache of its own yet falls back to the other app's for the sources the two share.
- **The packaged app's checks (rows 4, 13, 15 and 20).** `make` is cached, keeping `out/make` alone: the dmg, the setup exe and the zips. The unpacked app beside them is hundreds of MB more, and storing it once ran past the Windows job's time. So `unpack:made` puts the app back in `out/` from the made zip, and `audit:bundle`, `smoke:packaged` and Wren's `check:seal` read that one; all four run every time, in seconds. An entry is 250 to 600 MB, so a restore from Balerion takes a few minutes where making the app takes one or two; most runs need neither, since the job's 🔑 pass hands over the earlier build first.
- **Everything a release ships.** A pull request's run can write the remote cache, so a release makes its apps with `--skipRemoteCache`, and audits and tests its engine with it too.
- **The sources' receipt (row 5).** `record:sources` names the commit in the source bundle and its receipt (`git rev-parse HEAD` and a `git archive` of the repository), so it runs after every `build:native`, restored or not. The addon's audit, `audit:native`, is cached on the files the build leaves.
- **Uploads, deploys and servers.** `play:*`, `testflight:*`, `deploy*`, `db:*`, `serve:*` and `check:production` each do something a restore would skip. `test_build_jobs.py` names every Nx target CI runs uncached, and fails on one more.

## What a cache hit needs

- **The cache answering.** A job reads and writes the remote cache only when its `env` carries `NX_CACHE_URL` and `NX_CACHE_TOKEN` and the `nx-remote-cache` step right after its checkout gets an answer from Balerion; that step is what hands the cache to Nx. Without either, the job runs everything, which is also what a fork's pull request does. `pull-request-checks.yml` and `e2e-tests.yml` set both once in their top-level `env`, so every job carries them, and `test_native_ci.py` fails when a job sets the token again or a job that runs Nx goes without the step.
- **The same tools.** An Apple build, the addon and a Mac package are keyed on `xcodebuild -version`, so an entry made on another Xcode is never restored. The folder Xcode sits in is not in the key, so a Mac on the version `codemagic.yaml` names shares CI's entries. An Android build is keyed on the ABI it makes: CI's is `x86_64`, which `run-ci-builds` builds too, while a Mac's own emulator takes `arm64-v8a`.
- **Small outputs.** A cached target stores only what later steps read: the simulator app and the pod lockfiles for an Apple build, the `apk/release` folder for an Android one. Whole `Pods`, `DerivedData` or `android` folders are gigabytes and have failed to upload.
- **No link out of an output.** Nx refuses to restore an output holding a symlink that points outside it, and runs the task instead. The libmpv build copies MoltenVK's headers as files for that reason.
- **Honest inputs.** A target whose result depends on another project names that project's sources, as `e2e:browser` and `lighthouse` name the server's. A result that depends on an environment variable or a tool's version names it as an `env` or `runtime` input.
