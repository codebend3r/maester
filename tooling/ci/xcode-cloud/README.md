# Xcode Cloud

Apple's Xcode Cloud as extra Macs for Raven's iPhone and iPad suites, since GitHub hands out about
five at a time and ends a job it finds none for. The repository variable `XCODE_CLOUD_E2E` lists the
suites that run there; `docs/ci-jobs.md`, "Xcode Cloud", says what their jobs then do.

`MaesterCloud.xcodeproj` builds an empty framework: Xcode Cloud runs scripts only from a
`ci_scripts` folder beside a committed project, and the apps' own projects are generated.
`ci_scripts/ci_pre_xcodebuild.sh` does the work, and the branch it builds says what that is:

| Branch                         | What it runs                                      |
| ------------------------------ | ------------------------------------------------- |
| `xcode-cloud/<e2e job>/<name>` | That job's suite, through its `ci:*` root script  |
| Any other                      | Prints the Mac's Xcode, simulators, chip and disk |

## Set it up once

1. Open `MaesterCloud.xcodeproj` in Xcode. In the Report navigator, choose Cloud, then Get Started.
2. Pick the `MaesterCloud` framework and give Apple's GitHub app access to this repository alone.
3. Edit the workflow and leave its name, `Default`, which `scripts/xcode_cloud.py` looks for. It
   needs Xcode 27.3, one Build action for iOS (each action is another Mac running the whole suite),
   and Manual Start for any branch as its only start condition.
4. Under Environment add `NX_CACHE_URL` and `NX_CACHE_TOKEN` (as a secret), so the app is restored
   rather than compiled.
5. Commit the `xcshareddata/xcodecloud/manifest.json` Xcode adds to the project, whose ids
   `scripts/xcode_cloud.py` starts builds with.
6. Start a build of any branch, which only looks at the Mac, then name a suite in
   `XCODE_CLOUD_E2E`.

## What it can hold

- A paid Apple Developer membership includes 25 compute hours a month; 100 hours are US$49.99. Once
  they are spent no build starts, so a suite listed in `XCODE_CLOUD_E2E` fails until it is taken off.
- The iPhone and iPad suites each really ran about 26 times on main in December 2026; the rest were
  restored passes. At 26 runs a month:

  | Suite             | One build | A month  |
  | ----------------- | --------- | -------- |
  | `e2e-iphone`      | 44 min    | 19 hours |
  | `e2e-ipad`        | 26 min    | 11 hours |
  | `e2e-ipad-player` | 27 min    | 12 hours |

- Cancelling a job on GitHub does not cancel its build, which runs to its end and uses its hours.
- Developers report that a build ends at 120 minutes, and after 30 minutes with no output.
- The scripts cannot use `sudo`, and Xcode Cloud keeps no file they make, so a failure's screenshots
  are lost; its logs are saved with the job's.
