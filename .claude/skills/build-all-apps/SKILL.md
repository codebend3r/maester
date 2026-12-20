---
name: build-all-apps
description: >-
  Use when building every app, raven and Wren, and putting them on every physical device at once: "build all the apps", "build and deploy everything", "put this branch on all my devices", "build raven and Wren for the Apple TV, Google TV, iPads and iPhone", "update every device", "check everything builds". Builds the working tree and installs raven on the Google TV Streamer, the Apple TV, both iPads and the iPhone, and Wren on the Google TV Streamer, the Apple TV, both iPads and the iPhone. Packages Raven for Mac without installing it. Covers the order, the commands, what a Mac cannot build (Windows) and how long each takes.
---

# Build every app and put it on every device

The point of this skill is the devices: the working tree, both apps, built, installed and opened on every real device they run on. There are five, and nothing else is a target:

| Device             | raven | Wren |
| ------------------ | ----- | ---- |
| Apple TV           | yes   | yes  |
| Google TV Streamer | yes   | yes  |
| iPad (two of them) | yes   | yes  |
| iPhone             | yes   | yes  |

Wren on the TVs is its own app, `@wren/tv` (`apps/wren/wren-tv`), installed beside raven. The desktop app is built and never deployed: this skill does not touch `/Applications/Raven.app` or run `desktop:deploy`.

Run it from the repo root on a Mac with Apple silicon and Xcode. Each step goes through Nx, so a step whose inputs are unchanged replays from the cache in seconds.

Open the [dashboard](#the-dashboard) first, every time, and run every step through its runner, so the user watches each app reach each device.

Run the steps **one after another, never at once**: every device deploy regenerates a native project with `expo prebuild --clean`, and two prebuilds at once break each other. Run each long step in the background, report its steps as they print, and never ask before taking a device over: each install replaces the app on that device, over whatever is playing, and opens it.

## The steps

| #   | What                                              | Command                                                                           | Cold time                         |
| --- | ------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------- |
| 0   | Install                                           | `bun install --frozen-lockfile`                                                   | 1 min                             |
| 1   | Every project's build (web too)                   | `bun run build`                                                                   | 2 min                             |
| 2   | **Raven on the Google TV Streamer**               | `bun app:deploy:android-tv`                                                       | 20 min cold, 2 min warm           |
| 3   | **Raven on the Apple TV**                         | `bun app:deploy:tvos`                                                             | 15 min cold                       |
| 4   | **Raven on both iPads and the iPhone**            | `bun app:deploy:ios`                                                              | 15 min cold                       |
| 5   | Raven for Mac: native pieces                      | see [Desktop for Mac](#desktop-for-mac)                                           | 40 min, or seconds with a handoff |
| 6   | Raven for Mac: signed, notarized, audited package | see [Signing](#signing): `@raven/desktop:make` then `@raven/desktop:audit:bundle` | 5 min, plus Apple's notary        |
| 7   | **Wren on both iPads and the iPhone**             | `bun wren:deploy:ios`                                                             | 15 min cold                       |
| 8   | **Wren on the Google TV Streamer**                | `bun wren:tv:deploy:android-tv`                                                   | 20 min cold, 2 min warm           |
| 9   | **Wren on the Apple TV**                          | `bun wren:tv:deploy:tvos`                                                         | 15 min cold                       |
| 10  | Raven for Windows                                 | CI only, see [Desktop for Windows](#desktop-for-windows)                          | Windows only                      |

**Every Raven app comes first, then every Wren.** Steps 2 to 4 are one command, `bun run --sequential app:deploy:android-tv app:deploy:tvos app:deploy:ios`; Raven for Mac (steps 5 and 6) follows them, built and never installed; steps 7 to 9 are one more, `bun run --sequential wren:deploy:ios wren:tv:deploy:android-tv wren:tv:deploy:tvos`, so Wren is the app left in front on every device. Never use `bun deploy:devices` here: it runs the Wrens straight after the Raven devices, ahead of Raven for Mac. `bun run --sequential` stops at the first failure, so when one deploy fails, fix it and run the ones after it on their own, Raven's before any Wren's.

## The dashboard

Every run of this skill shows its progress at **http://localhost:4791**: a card per app per device with its phase (Prepare, Build, Connect, Install, Launch, Finish), its milestones with times, each iPad and iPhone by name, the last log lines, and a column for this Mac (install, build, the Mac package, Windows as CI only). It lives in `dashboard/` beside this file:

- `run.ts` runs one command, prints what it prints, and writes each line as a timestamped event to `~/Library/Logs/build-all-apps/run.log`. `--step <key>` names the step a command is; a `bun run --sequential` line names its own. `--new-run` moves the last log aside (five are kept), so the board starts empty.
- `server.ts` tails that log, folds it into the board (`model.ts`) and streams it to the page (`index.html`, `page.ts`, `page.css`) over server-sent events. It reads the fixed log path, so a dashboard started in one session shows a run from any other.
- `mac_package.sh` is step 6, its `==>` lines the Mac card's milestones.

Start it at the top of every run, before step 0:

```bash
D=.claude/skills/build-all-apps/dashboard
lsof -nP -iTCP:4791 -sTCP:LISTEN
```

If that shows `bun .claude/skills/build-all-apps/dashboard/server.ts` (or `bun server.ts` with the cwd in this folder), reuse it. Anything else on 4791 is stopped only once its command shows it is an older copy of this dashboard; never kill an unknown process. Otherwise start it detached so it outlives the turn, then open it in Zen (never Chrome, never a Playwright browser):

```bash
nohup bun "$D/server.ts" > ~/Library/Logs/build-all-apps/server.log 2>&1 &
open -a Zen http://localhost:4791
```

Then every step runs through `run.ts`, each in the background:

| #     | Through the runner                                                                                     |
| ----- | ------------------------------------------------------------------------------------------------------ |
| 0     | `bun $D/run.ts --new-run --step mac:install -- bun install --frozen-lockfile`                          |
| 1     | `bun $D/run.ts --step mac:build -- bun run build`                                                      |
| 2-4   | `bun $D/run.ts -- bun run --sequential app:deploy:android-tv app:deploy:tvos app:deploy:ios`           |
| 5-6   | `bun $D/run.ts --step mac:package -- bash $D/mac_package.sh` (step 5 first, if the handoff is missing) |
| 7-9   | `bun $D/run.ts -- bun run --sequential wren:deploy:ios wren:tv:deploy:android-tv wren:tv:deploy:tvos`  |
| rerun | `bun $D/run.ts --step app:deploy:ios -- bun app:deploy:ios` (the deploy's own key)                     |

A rerun of one step shows as its next run on the same card, with the earlier runs folded away and each iPad's and iPhone's latest result kept. `run.ts` exits with the command's code, so a failure stops the chain as before. Read the log the runner prints, or `run.log`, to report steps as they land; the step keys are the `STEP_KEYS` in `dashboard/model.ts`. When the deploy scripts gain a new closing line, add it to the patterns in `model.ts` so its card ends on it.

Before the device steps, export Xcode:

```bash
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
```

The shell's own `JAVA_HOME` is Homebrew's newest Java, which Gradle refuses, so the Android builds (`apps/raven/app/scripts/assemble_android.sh`) run Gradle on Android Studio's JDK whatever the shell names. `xcode-select` may point at the Command Line Tools, where `devicectl` and Forge's `actool` do not exist (`tool 'actool' requires Xcode`); `DEVELOPER_DIR` settles it for the shell without changing the system setting.

Never stop until every app is built and on every device. A failed step is fixed and run again, then the steps after it run; the skill ends only when every deploy has printed its closing line and the Mac package is built. Never end the turn with a deploy left, and never stop to report a failure or offer a rerun. A device that is off or out of reach is not a failure of the others: say which one and go on.

## What each deploy does and needs

- **Wren on the Google TV Streamer** and **Apple TV**: the `deploy-wren-tv` skill, the same scripts run for Wren on TV's folder and id; they print `Wren is on the Android TV` and `Wren is on the Apple TV`.
- **Google TV Streamer** and **Apple TV**: the `deploy-tv-apps` skill holds the details (discovery, the adb relay, pairing, a sleeping Apple TV). They print `raven is on the Android TV` and `raven is on the Apple TV`.
- **raven on the iPads and the iPhone** (`apps/raven/app/scripts/deploy_ios.sh`): reads the team off the keychain, regenerates `ios/` with it, builds one signed Release for `generic/platform=iOS` into `build/ios-device`, then installs and launches it on every paired physical iPhone and iPad `xcrun devicectl list devices` shows. A device out of reach for two minutes (`IOS_WAIT_SECONDS`) is skipped and named at the end; a locked one is either refused the install (skipped, named locked) or takes it unopened; unlock it and run the deploy again. `IOS_DEVICES="Morty Jr,Naruto Smith"` limits it. It ends with which devices have raven open, which have it installed and which were skipped.
- **Wren on the iPads and the iPhone** (`apps/wren/wren-app/scripts/deploy_ios.sh`): the same script, run for Wren's folder, Xcode project and bundle (`tv.maester.wren`), so it takes the same variables and ends with the same three lists, naming Wren. It launches last, so Wren is the app left in front on each device.
- **Old builds go.** Once a deploy has installed an app, it removes the ids that app shipped under before (`apps/raven/app/scripts/retired_apps.sh`: `retired_ids_of` gives each app's by its current id: Raven's `io.github.codebend3r.raven.app`, Wren's `app.netlify.wren` and `app.netlify.wren.tv`), so each device keeps one Raven and one Wren icon. When an app's bundle id or package changes again, add the old one there.

Every device app builds the development variant (`APP_VARIANT=development`, plain http to a LAN server allowed); `APP_VARIANT=production` before each step builds the strict release. Never set `EXPO_PUBLIC_RAVEN_BYPASS_ORIGIN` for a device: that is the fixture build, which looks for a server on the device itself.

## Signing

Every build this skill makes is signed by the team **VF8PR3CHKX** (Chester Rivas, an Individual membership of the Apple Developer Program, so its Apple ID is the Account Holder).

**Raven for Mac is signed with the Developer ID and notarized.** Step 6 is:

```bash
export RAVEN_SIGN_IDENTITY="Developer ID Application: Chester Rivas (VF8PR3CHKX)"
export RAVEN_NOTARIZE_PROFILE=raven
bunx nx run @raven/desktop:make
bunx nx run @raven/desktop:audit:bundle
```

`forgeOptions.ts`'s `signingFrom` reads both: the identity signs the app with the hardened runtime through `osxSign`, and the profile has Forge send it to Apple's notary and staple the ticket. Notarizing waits on Apple, a few minutes as a rule. With `RAVEN_SIGN_IDENTITY` set, `audit:bundle` also asks Gatekeeper (`spctl`), so a pass is a build Gatekeeper accepts. To check by hand:

```bash
A=apps/raven/desktop/out/Raven-darwin-arm64/Raven.app
codesign --verify --deep --strict --verbose=2 "$A"   # valid on disk, satisfies its Designated Requirement
xcrun stapler validate "$A"                          # The validate action worked!
spctl -a -vvv -t exec "$A"                           # accepted, source=Notarized Developer ID
```

The dmg (`out/make/dmg/darwin/arm64/raven-player-<version>-arm64.dmg`) is not signed itself (`spctl` on it says `no usable signature`); the app inside carries its stapled ticket, which is what Gatekeeper checks once it is copied out. Without the two variables `@raven/desktop:make` signs ad hoc, which runs on this Mac (a local build has no quarantine) and nowhere else; `Unnotarized Developer ID` from `spctl` means the identity was set and the profile was not.

What the Mac holds for it, and how to set it up again on another Mac:

- **The certificate**, `Developer ID Application: Chester Rivas (VF8PR3CHKX)` in the login keychain with its private key (`security find-identity -v -p codesigning` lists it). Xcode's Manage Certificates refuses to make one ("This operation can only be performed by the Account Holder") even for the Account Holder, so make it on the website: a CSR from Keychain Access (Certificate Assistant, Request a Certificate From a Certificate Authority, saved to disk) or `openssl req -new -newkey rsa:2048 -nodes`, its key imported into the login keychain (`openssl rsa -traditional`, then `security import <key> -k ~/Library/Keychains/login.keychain-db -t priv -f openssl -T /usr/bin/codesign`); then developer.apple.com, Certificates, **+**, Developer ID Application, upload the CSR, download the `.cer` and add it to the **login** keychain. To move it to another Mac, export the identity as a `.p12` from Keychain Access.
- **The notary profile `raven`**, in the keychain through `xcrun notarytool store-credentials raven --key <.p8> --key-id <key id> --issuer <issuer id>`. The key is an App Store Connect **Team Key** with the Developer role (appstoreconnect.apple.com, Users and Access, Integrations, App Store Connect API); its `.p8` downloads once and lives in `~/.appstoreconnect/private_keys/`, mode 600. The Issuer ID is shown above the keys table. `xcrun notarytool history --keychain-profile raven` proves the profile works.
- **CI** signs a tagged release the same way once the repo has `RAVEN_DEVELOPER_ID_P12` (the exported `.p12`, base64), `RAVEN_DEVELOPER_ID_P12_PASSWORD`, `RAVEN_NOTARY_KEY` (the `.p8`), `RAVEN_NOTARY_KEY_ID` and `RAVEN_NOTARY_ISSUER_ID` (`.github/actions/raven-desktop-signing`). Setting secrets publishes them to GitHub, so only on the user's say-so.

**The Apple TV, iPhones and iPads are signed with Apple Development**, which the deploy scripts pick up themselves: they read the team off the keychain's Apple Development certificate and build with `-allowProvisioningUpdates`, so Xcode makes or renews the profiles (a year each on this paid team). That needs the Apple ID signed in to Xcode (Settings, Accounts); `No Accounts: Add a new account in Accounts settings` from `xcodebuild` means it is not, and only the user can sign in. A revoked Apple Development certificate beside a valid one is harmless.

Never put a key, a password or a `.p8` in the repo, a log line or a commit.

## Desktop for Mac

`@raven/desktop:make` runs `stage:mpv`, which copies libmpv and the addon from `libs/raven/mpv/resources/darwin-arm64`. Get them first:

1. If `libs/raven/mpv/resources/darwin-arm64/raven_mpv.node` exists, use it.
2. Otherwise `bun run ci:desktop:e2e` downloads CI's native handoff from a recent `e2e-tests.yml` or `pull-request-checks.yml` run whose addon sources match this checkout and unpacks it in place (it needs `gh auth login`), then runs the desktop e2e.
3. If no run has a matching handoff, build them from source as the `raven-desktop-native` action does: `brew install cmake ninja meson pkgconf`, `xcodebuild -downloadComponent MetalToolchain` when `xcrun metal --version` fails, then `bunx nx run @raven/mpv:fetch:libmpv` and `bunx nx run @raven/mpv:build:native`. The `get-started` skill covers this toolchain.

Then `bun run mpv:native` audits them and runs the headless libmpv tests, as CI does.

## Desktop for Windows

A Mac cannot build it: the addon, libmpv and Forge's installer are all Windows x64. On a Windows x64 machine, from the repo root: `bun install --frozen-lockfile`, `bunx nx run-many -p @raven/mpv -t audit:native:windows test:native:windows`, `bunx nx run @raven/desktop:make`, `bunx nx run @raven/desktop:audit:bundle`, `bunx nx run @raven/desktop:smoke:packaged`; the installer lands in `apps/raven/desktop/out/make`. From the Mac the only way is a pull request's checks (`🎬 Build Raven Windows native`, `🎬 Build Raven Windows app`). Never report Windows as built after a Mac run.

## Afterwards

Leave the dashboard running, so the board stays up after the turn ends. Report per device and per app: the branch and commit (`git log --oneline -1`), whether uncommitted changes went with it (`git status --short`), the variant, and whether its deploy printed its closing line (open, installed but not opened, or skipped and why). All five devices are named, with raven and Wren apart on each. For the Mac package, say whether Gatekeeper accepted it as notarized and that it was not installed. Name Windows as not built.

## Common mistakes

- Installing the desktop app: this skill packages Raven for Mac and leaves `/Applications` alone.
- Deploying raven and leaving Wren out: every device gets both.
- Treating a `ci:raven:*` or `ci:wren:*` run as a deploy: it installs the fixture build, never on a device, and that build cannot reach a real server.
- Running two deploys at once: the prebuilds collide.
- Asking before taking a TV, a tablet or a phone over, or asking for a device's address: the scripts find them.
