# Raven (macOS)

Part of [Raven's README](../README.md).

Raven also comes as a desktop app, for Apple Silicon Macs and 64-bit Windows. It is the Raven web app in its own window, with the same pages, look, sign-in and library as the browser, plus what a browser cannot do. Every video plays through libmpv rather than the browser, so MKV, HEVC, Dolby audio, DTS and TrueHD all play as they are, with no remux or transcode. It keeps copies of your titles on the Mac to play with no server at all, and plays videos from your own disk under the same controls.

## Install it

Each release (`vX.Y.Z`) on the repo's [Releases page](https://github.com/codebend3r/maester/releases) carries six assets: `raven-player-<version>-arm64.dmg`, the same app as `raven-player-<version>-arm64.zip`, `raven-player-<version>-sources.tar.gz` (macOS's libmpv and every library it is built from), `raven-player-<version>-x64-setup.exe`, the same app as `raven-player-<version>-x64.zip`, and one `SHA256SUMS` over all of them. Pick the newest entry with three numbers, such as `v0.6.0`. The `vX.Y.Z.N` entries, the one marked Latest among them, are builds of each merge and carry no app.

On a Mac, Homebrew installs it too: `brew tap maester-tv/tap`, `brew trust maester-tv/tap`, `brew install --cask raven`, and `brew upgrade --cask raven` moves to the next release. On Windows, run the setup exe, which installs Raven for your account with no administrator and adds a Start menu shortcut (or unzip the zip anywhere and run `Raven.exe`); the installer is unsigned, so SmartScreen warns once. The release's install notes (`apps/raven/desktop/release/install-notes.md`) give both in full. On a Mac:

1. Download the dmg (or the zip) and `SHA256SUMS`, and check them in Terminal, in that folder: `shasum -a 256 -c SHA256SUMS --ignore-missing`. Each file you downloaded says `OK`.
2. Open the dmg and drag Raven to Applications (or unzip the zip and move Raven there).
3. Open it. Raven is signed with a Developer ID and notarized by Apple, so macOS opens it without asking you to approve it.

The app keeps its settings, resume points and downloads in `~/Library/Application Support/raven`.

## Using it

- **It is Raven.** Browse, search, sign in and play as you do on the web. The app loads Raven web from a page of its own on this Mac, `http://localhost:47484`, and passes `/api` on to the Raven server in use. The one the app was built for is home, and every launch starts there. Settings' Servers section and the server switcher in the side menu's Manage group add, rename, remove and switch between your account's other servers, as on the web: the app checks a new address's `/api/health` for its id, and switches only to a server your account lists whose health answers that same id. A switch moves playback, downloads and the sidebar's pins with it, and pins on your other servers show beside home's, each with its server's name. Downloads from every server stay and play from Downloads at any time; a server's unfinished downloads go on only while it is the one in use. `raven://` links name the home server and open only while it is in use. Another app holding port 47484 stops Raven starting, and it says so.
- **Sign in** with the web app's own sign-in, which asks Supabase directly. The page hands its session to the app, which keeps it in memory only, so playback and downloads act as your account. After a relaunch the page signs in again by itself while its session lasts.
- **Locked libraries** stay unavailable. No client asks for the PIN: the page says a library is locked and offers nothing to open it, and Raven's own server calls carry whatever unlock cookie the page already holds.
- **Every title plays in mpv.** Play on a movie or an episode opens the native player, and prefers a finished download over the server. The player shows why a title will not play (signed out, waiting for approval, a locked library, gone from the server, server out of reach) instead of a blank window.
- **Without the server** the app shows Downloads, a download already playing and Settings, and goes back to the page you were on when the server answers again.

## Links

- **Open Link** (File menu, Command L) takes a `raven://play` link or a Raven watch page's address. Following a `raven://play` or `raven://download` link from a browser does the same.
- The app opens links for its own server only: the origin it was built for, and any alias origins it was built with (a LAN address beside the public name, say). A link to any other server is refused, and nothing is fetched.
- With **Open videos in Raven** on in Raven web's Settings, in each browser on a Mac where Raven is installed, the browser offers "Open in Raven" for videos it cannot play, and "Download to Raven" on a title's page. The browser asks before handing the link over. Inside the app, Download is always there and needs no link.

## Accounts in Raven

- **Your account follows you.** A download's plays and resume spot are tagged with the account signed in when the title was opened, or the last account to sign in while none is, and are sent only under that account's token, so another account signing in on the same Mac never sends them. A title left playing while another account signs in stays the first account's to the end.
- **Playback.** A server title plays through a small relay inside Raven that listens on this Mac's loopback address only. mpv asks the relay for each range, subtitle file and seek, and the relay adds a short-lived media ticket for that one title, renewing it every four minutes, so a film plays and seeks past the server's five-minute ticket with no new sign-in. If your access is removed, the next request fails and the player says "Your access to Raven was removed." Away from home, when a file's bitrate is over the server's remote limit, Raven plays the server's transcode at that size instead of the original, so it can still seek. Downloads always keep the original file.
- **Downloads** use a ticket per fetch run, subtitles first. The server's downloads mint at most 16 tickets in five minutes, so a long queue waits its turn rather than failing. A sign-in that ends or is removed stops the running files and keeps their bytes; sign in again and Retry.
- **Logs** hold none of it: no password, email, token, ticket or relay secret.

## Downloads

- **Download:** inside the app every movie, episode, season, show and saga page offers it beside Play. Raven asks first: what you are downloading, how many files and how big, and how much the disk has free. A title in a locked library says so and is not downloaded. Raven leaves at least 2 GB of the disk free, and says so instead of offering Download when the files will not fit. Nothing is queued before you choose **Download**, and a file already on the Downloads page is skipped.
- **What is kept:** the server's original file, the same bytes Raven streams, and its subtitle files. They live in `~/Library/Application Support/raven/downloads`, a folder per title, and the list of them in `downloads.json` beside it. Settings, Downloads, **Show in Finder** opens the folder; you cannot pick another one yet.
- **The Downloads page**, from the side menu (its badge counts what is queued or downloading), lists every file, newest first, with a show's or saga's files together in play order, and the disk's free space. Each row offers **Play** once the file is whole, **Pause** or **Resume**, **Retry** after a failure, a **Delete once watched** switch and **Delete**; the header has **Pause all** and **Resume all**. Two files download at a time. A download picks up where it stopped after a quit, a sleep or a dropped connection: when the server cannot be reached, its files wait, and Raven tries again every five minutes, at launch and after a sleep.
- **Playing a download** uses the native engine, with resume, track picks, and Next for the rest of its show or saga. The player says "Downloaded from Raven". A title you streamed partway opens where the server had it when you downloaded it.
- **Delete once watched** deletes a download ten minutes after it counts as watched (the library's **Watched at**), and the row counts down: "Deletes in 7 minutes". Quit before then and the clock carries on at the next launch, or deletes at once when the ten minutes have passed. It never deletes a title while it plays, or while you are in the middle of it. Turned on for a title already watched, it starts the ten minutes then. The ask's checkbox starts from your last choice, which Settings, Downloads also sets.
- **What reaches the server:** that you played a download and where you stopped, as plays and progress reports, as streaming sends them, so Continue watching, History and the watched marks come out right. Raven sends them a couple of seconds after each save while the server answers, at launch, whenever the app reads the list of downloads (Downloads, Settings and the badge) or an account signs in, and every five minutes while anything waits. Before it deletes a download it gives the server two seconds to hear what was watched, and what the server has not heard yet is kept until it does, unless the server no longer has the title. History dates the play when the server hears of it, not when you watched.
- **Where the bytes come from:** when the server lists media origins (`RAVEN_MEDIA_ORIGINS`), Raven fetches 256 KB from each and picks the one that answers best, preferring `lan` over `public` when they are close, as the browser does; it then fetches with a media ticket for that one file. When it lists none, or none answers, Raven fetches from the server's own address with an account ticket. The page never sees a media origin or a ticket.
- **Deleting:** **Delete** on a row and **Delete all downloads** in Settings delete the files from the disk.
- **Upgrading** from a Raven that kept a list of servers keeps the downloads of any whose address matches this build's server or an alias; downloads from other servers are not played from any more.

## This computer

Settings, This computer, picks how sound leaves the Mac:

- **Speakers or TV (PCM, up to 7.1)**, the default: everything is decoded and mixed for the output.
- **Receiver passthrough:** the formats your receiver decodes go to it as they are. On macOS that is Dolby Digital (AC3) and DTS core; TrueHD, DTS-HD MA and E-AC3 still play as PCM. The receiver then sets the volume.
- **Headphones**, with spatial audio for AirPods.

The output device is the system's unless you pick one.

## Diagnostics

- **Logs** are in `~/Library/Logs/raven` (Help, Show Logs): `raven.log`, rotated through `raven.log.1` to `raven.log.4` at 1 MB each. They record launches, what kind of thing was opened (`open file .mkv`, `open server title 7 on raven`), refusals, mpv's warnings and errors, and the budget marks (`raven-launch-ms`, `raven-memory-idle-mb`, `raven-quit-ms` and the rest). Every line is redacted before it is written: no cookie values, PINs, passwords, request bodies, file paths, file names, tokens, tickets, relay secrets or email addresses. The log can name your server (`open server title 7 on raven`) and the titles of your downloads, so read it before you attach it to a public issue.
- **Crash reports** stay on the Mac, in `~/Library/Application Support/raven/Crashpad` (Help, Show Crash Reports). Nothing uploads them.
- **Copy Diagnostics** (Help) puts six lines on the clipboard for a bug report: Raven's version and whether it is packaged, the macOS version, the Electron, Chromium and Node versions, the mpv and FFmpeg versions (or why the video engine is unavailable), hardware decoding, and the display's refresh rate and EDR headroom. It holds no paths, file names, server addresses or cookies.

Nothing leaves the Mac unless you send it.

## Updates

Once a day at launch, Raven asks GitHub for the repo's releases and looks for a newer full release (`vX.Y.Z`, not a draft or a prerelease) with this platform's app attached (the dmg on a Mac, the setup exe on Windows). GitHub lists the releases by tag name, so a run of `vX.Y.Z.N` builds can push the app's release off the first page; Raven reads up to five pages of 100. It says this is the newest release only when it found that release in what it read; when GitHub listed none with the app, it says so instead. It sends nothing else, and installs nothing. A newer release shows a toast, "Raven X.Y.Z is out. Settings has what's new.", and Settings, Updates offers **See what's new** (the release page). Check for Updates in the Raven menu and **Check now** in Settings, Updates, check at any time; turn off **Check for updates once a day** there to stop the daily check. Raven does not update itself: download the new release and install it over the old one.

## Build it

From the repo root, on an Apple Silicon Mac, with the CI-built libmpv and addon in `libs/raven/mpv/resources/darwin-arm64` (see the [library README](../../../libs/raven/mpv/README.md); they are built in CI, not on a laptop).

The app builds `@raven/web` first and serves that build, so there is one UI. The server it talks to is fixed at build time:

- `RAVEN_DESKTOP_SERVER_ORIGIN` is the Raven server's address. Unset, the app points at Raven's public origin, `https://raven-player.synology.me:8443` ([Remote access](remote-access.md)), so a viewer who signs in sees the same library and picks up where the web left off, at home or away. An install from before this, set up for the Netlify address, keeps its downloads and its last account. Set it to `http://localhost:8484` to build against a local `bunx nx run @raven/server:dev`.
- `RAVEN_DESKTOP_LINK_ORIGINS` is an optional comma separated list of other origins whose `raven://` links name the same server, such as a LAN address. Links from the web app's Netlify site (`https://raven.maester.tv`, and `https://raven-player.netlify.app`, which still serves it) are accepted for the default server without it.

An unpackaged `dev` run reads both from the environment too, so a different server needs no rebuild.

```bash
RAVEN_DESKTOP_SERVER_ORIGIN=https://raven.example.synology.me:8443 bunx nx run @raven/desktop:dev   # builds, then runs electron . (unpackaged)
bunx nx run @raven/desktop:make           # the app (signed ad hoc without RAVEN_SIGN_IDENTITY), its dmg and zip, under apps/raven/desktop/out
bunx nx run @raven/desktop:audit:bundle   # every Mach-O arm64, signed, linked only inside the app
bunx nx run @raven/desktop:smoke:packaged # launches the packaged app, waits for its marks, quits it
bunx nx run @raven/desktop:e2e            # Playwright against electron .
```

`smoke:packaged` runs the packaged app as a person would, with your own `~/Library/Application Support/raven` and `~/Library/Logs/raven`, and refuses to start while another Raven runs. In the PR checks, the `🎬 Build Raven Mac app` job runs `make`, `audit:bundle` and `smoke:packaged` and uploads the app as `raven-player-darwin-arm64-<sha>`. `🎬 E2E Raven Mac desktop` runs `e2e` on main, once the PR merges, on the native pieces the PR's checks built.

## Release it

1. Cut the release with the `version-bump` skill, with `--push`: one `Release vX.Y.Z` commit and its tag, pushed together. The tag runs `release.yml`, which makes the GitHub release from the commit log, and `desktop-release.yml`, which builds, audits and smoke-tests Raven, waits for that release, attaches the dmg, the setup exe, the two zips and the sources, writes one `SHA256SUMS` over them, and appends the install notes (`apps/raven/desktop/release/install-notes.md`) once. A re-run replaces the assets and leaves the notes. Only a three-number tag (`v0.6.0`, `v0.6.0-rc.1`) runs it; a `vX.Y.Z.N` build tag never does.
2. A pull request that touches the release's files (the workflow, the shared native build action, `forge.config.ts`, `src/build/` or `release/`) runs `desktop-release.yml` as a dry run, which builds the assets as a workflow artifact and never publishes. So does a run from the Actions tab.
3. Dispatching that dry run on `main` before tagging builds what the tag will, at the old version (the tag builds the Release commit, which carries the new one, and checks the tag against it), so a broken release shows before the tag exists. It does not make the tag's build faster. Both workflows restore the libmpv source build (`@raven/mpv:fetch:libmpv`, an Nx cached target) from the Nx remote cache on Balerion (`scripts/nx-cache/README.md`), through the `nx-remote-cache` step after each checkout, which hands Nx the cache only when Balerion answers. The `.nx/cache` fallback saves nothing: Nx keeps its local cache in `~/.nx/<workspace id>/cache`, and even moved to `.nx/cache` with `NX_CACHE_DIRECTORY` it is found only through a database named for the machine, so the next runner misses it. So when the remote cache is down or holds no entry, every `🎬 Build Raven Mac native` job and every release build compiles libmpv from source, 11 to 14 minutes on recent runs, well inside the release job's 150 minutes. A hit needs the same inputs (the source lock, the patches, the build scripts, node-addon-api's version and the Xcode version).
