# Raven app (iPhone, iPad, Apple TV, Android TV)

Part of [Raven's README](../README.md).

Raven app is Raven on iPhone, iPad, Apple TV, Android TV and Android phones: browse the libraries, search, resume, play, and mark watched and favourite. Managing a library stays in the web app. It is `@raven/app`, an Expo app on `react-native-tvos`; its [README](../app/README.md) covers how it plays, its Settings, the dev loop and the device checklist. Store builds go to TestFlight (`bunx nx run @raven/app:testflight:ios`, `bunx nx run @raven/app:testflight:tvos`, or each release's tag once `TESTFLIGHT_UPLOAD` is `on`) and, as App Bundles signed with the upload key, to Google Play (`bunx nx run @raven/app:play:android-tv`, `bunx nx run @raven/app:play:android`). Without them, an Apple device installs it from Xcode with a free Personal Team, and an Android TV sideloads the APK, as below.

## What you need

- A Mac with Xcode in `/Applications/Xcode.app`, CocoaPods and watchman: `brew install cocoapods watchman`. Prebuild runs `pod install`, and watchman keeps Metro, the bundler a debug build loads from, serving your latest change; `start` stops at once without it.
- Node 22.18 or newer, and an Apple ID for the Personal Team.
- For Android TV: Android Studio, its SDK as `ANDROID_HOME` and its bundled JDK as `JAVA_HOME`, as the [app README](../app/README.md#what-you-need) sets them. `adb` is in the SDK's `platform-tools`.

## Which server

The app's home is Raven at its public origin, `https://raven-player.synology.me:8443` ([Remote access](remote-access.md)), as the desktop's is, fixed in the build and always first on the list; it signs in there with the same Supabase account as the web. It never asks for the PIN, and a locked library stays unavailable.

The account's other servers ([Several servers](servers.md)) follow home on every device: **Settings → Servers** lists them, the one in use marked, adds one by its address (asked for its `serverId` on its open `/api/health` first), and renames or removes the account's own, so a server added on the web shows here and the other way round. With two or more, the iPad's side menu, the iPhone's More sheet and the TV's side menu on Home name the servers to switch to; a switch opens that server's Home, and its Libraries lists only its own libraries. Each library's card on Libraries has **Pin**, and the same menus list the account's pins on every server, each with its server's name in very small, muted type while there are several, unless **Settings → Servers → Show the server on pinned libraries** is off (the account's choice, the web's too); a pin on another server switches to it as it opens. Home's rows follow the pins on the server in use, or show every library while there are none there. The list is kept on the device too, with the server last used, so away from the network the app opens on it and its downloads still play. A server that leaves the account's list (removed on another device) sends the app back home; its downloads stay on the device, kept under its id, until the account changes. A release build reaches https servers only, as it does home.

A release build reaches that HTTPS address only. Development builds may use plain HTTP for Metro and for the end to end fixture. The fixture build sets `APP_VARIANT=development` and `EXPO_PUBLIC_RAVEN_BYPASS_ORIGIN=http://127.0.0.1:8490`, which skips account sign-in on that accountless server and starts at its PIN.

## Install it on iPhone, iPad and Apple TV

1. Generate the native project, from the repo root: `bunx nx run @raven/app:prebuild:ios` for an iPhone or iPad, or `bunx nx run @raven/app:prebuild:tvos` for an Apple TV. Both write `apps/raven/app/ios`, so generate it again when you switch.
2. Open `apps/raven/app/ios/raven.xcworkspace` in Xcode. In Xcode's Settings, Accounts, add your Apple ID; it becomes your Personal Team. In the `raven` target's Signing & Capabilities, keep Automatically manage signing on and pick that team. A prebuild writes the project afresh, so pick the team again after each one. If Xcode says the bundle identifier `tv.maester.raven` is not available, another team has it: give it one of your own there.
3. In Product, Scheme, Edit Scheme, set Run's Build Configuration to Release, so the app carries its own bundle and needs no Metro.
4. Connect the device. An iPhone or iPad by cable; turn on Developer Mode in its Settings, Privacy & Security when it asks. An Apple TV pairs over the network: on the TV open Settings, Remotes and Devices, Remote App and Devices, then pick it in Xcode's Window, Devices and Simulators and type the code it shows.
5. Pick the device as the destination and choose Product, Run. The first launch may refuse an untrusted developer: trust your Apple ID in the device's Settings, General, under device management.

If the build stops at bundling because it cannot find `node`, write `export NODE_BINARY=<the path that command -v node prints>` into `apps/raven/app/ios/.xcode.env.local`.

A Personal Team's profile lasts 7 days, and then the app no longer opens. Reinstall it each week: connect the device and choose Product, Run again. Installing over it keeps its servers, sign-ins and settings. A free team keeps at most three of its apps on a device at once.

## Install it on Android TV

1. Build the APK from the repo root, with `ANDROID_HOME` and `JAVA_HOME` set: `bunx nx run @raven/app:build:android-tv`. It generates `apps/raven/app/android` first and writes `android/app/build/outputs/apk/release/app-release.apk` under the app. It is signed with the generated project's debug key, so it needs no account.
2. On the TV, turn on Developer options (press the build number in Settings' About seven times), then network debugging in them.
3. Connect and install, from the repo root:

   ```bash
   $ANDROID_HOME/platform-tools/adb connect <tv>:5555
   $ANDROID_HOME/platform-tools/adb install -r apps/raven/app/android/app/build/outputs/apk/release/app-release.apk
   ```

   The TV asks to allow the connection the first time. A TV that offers Wireless debugging instead pairs first with `adb pair` and the address and code it shows. `-r` replaces an installed Raven and keeps its servers and settings.

A sideloaded APK has no expiry: reinstall only to update it.

## Test it end to end

Which features each Raven app's end to end suite covers, and where the gaps are, is a table of its own: [End to end coverage, app by app](e2e-coverage.md), and Wren's apps have theirs: [Wren's end to end coverage](../../wren/docs/e2e-coverage.md).

The Maestro flows in `apps/raven/app/e2e` sign in to a real Raven server, then browse, search and play it. That server comes from the repo with a fixture library:

```bash
bunx nx run @raven/server:serve:fixture
```

It encodes two short clips with ffmpeg into a temporary folder, a film and an episode, both in open libraries, matches both against a fake TMDB, and listens on `http://127.0.0.1:8490` until you stop it, when it deletes the folder. Once its libraries are scanned it prints `raven fixture server ready at http://127.0.0.1:8490`.

With it running, build the development variant (plain http to the loopback needs it), install it on a booted iPhone simulator and run the flows, which need [Maestro](https://maestro.mobile.dev) (`brew tap mobile-dev-inc/tap`, then `brew install mobile-dev-inc/tap/maestro`):

```bash
APP_VARIANT=development EXPO_PUBLIC_RAVEN_BYPASS_ORIGIN=http://127.0.0.1:8490 bunx nx run @raven/app:build:ios
xcrun simctl install booted apps/raven/app/build/ios/Build/Products/Release-iphonesimulator/raven.app
bunx nx run @raven/app:e2e
```

Maestro's driver installs only on iPhone and iPad simulators, so those flows run on an iPhone and again on an iPad, while an XCUITest presses the Siri Remote's buttons on Apple TV (the [app's end to end notes](../app/docs/end-to-end.md) have its steps). On Android TV Maestro drives the emulator with the remote's keys (`bunx nx run @raven/app:e2e:android-tv`, and `e2e:android-tv:player` for the flows that play video, with steps there). In the PR checks, four builds upload what they made: `🎬 Build Raven Android TV` and `🎬 Build Raven Android phone` in jobs of their own, and `🎬 Build Raven iPhone` and `🎬 Build Raven Apple TV` as steps of 🪄 Mac builds on Codemagic, which builds every Mac app. No flow runs on a PR. Once the PR merges, the push to main downloads the Android builds, has Nx restore the Apple ones on Codemagic, and runs `🎬 E2E Raven iPhone`, `🎬 E2E Raven iPad` and `🎬 E2E Raven iPad player` (both on the iPhone's build) and `🎬 E2E Raven Apple TV`, one after another in 🪄 Mac E2E on Codemagic, `🎬 E2E Raven Android TV` and `🎬 E2E Raven Android phone`, and the flows that play video in `🎬 E2E Raven Android TV player` and `🎬 E2E Raven Android phone player`, each against a fixture server of its own. [CI jobs](../../../docs/ci-jobs.md#where-the-end-to-end-tests-run) has the detail.
