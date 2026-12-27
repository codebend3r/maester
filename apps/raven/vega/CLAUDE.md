# Claude context for Raven on Vega OS

`@raven/vega` is Raven on Amazon's Vega OS, the Linux-based system on the newer Fire TV sticks. The rules that apply to it are in the root `CLAUDE.md` and `apps/raven/CLAUDE.md`; this file holds what only this app needs.

## Two installs

- **The workspace member is `apps/raven/vega`.** Its `package.json` is what Nx and Bun's workspaces see: the scripts, the lint, format and type tooling, and `@raven/core`, `@raven/native` and `@raven/ui`.
- **The Vega project is `apps/raven/vega/device`, installed on its own.** Vega needs upstream React Native 0.83.0 and React 19.2.0, and the root `package.json` overrides `react-native` to the tvOS fork for every workspace, so the device folder sits outside the workspace globs (`apps/*/*` stops one level above it) with its own `package.json`, `bun.lock` and `bunfig.toml` (hoisted, since the Vega CLI expects npm's flat `node_modules`). `install:device` installs it: `build:release` and `build:debug` run it first, and it is an uncached Nx target that `typecheck` and `test` depend on, so a fresh checkout (the PR checks) has the device's packages before either runs.
- **No target is called `build`.** The builds need Amazon's Vega SDK, and `verify`, `affected` and the PR checks run every project's `build` on machines without it; so the release is `build:release`, as the device app's builds are named per platform.
- **A pull request builds the release packages.** `🎬 Build Raven Fire TV` (`.github/actions/raven-vega-app`) installs the SDK on Linux without the virtual device and uploads the three `.vpkg` files as `raven-vega-<sha>`. No release attaches them until device sign-in lands.
- **Metro finds the workspace libraries by path.** `device/metro.config.ts` maps `@raven/core`, `@raven/native`, `@raven/ui` and the `@shared/http` core imports to their folders and watches them, so the app bundles their built `dist`. From `@raven/ui` the app imports only its router-free entries: `@raven/ui/search` (`useSearch`, which holds every search box in raven) `@raven/ui/queries` (`ravenQueriesFor`, every read's key and options, shared with the other Ravens, which `src/queries/queries.ts` calls with the TV's `api` and adds only its own timings to, and `bingeStateQuery`) `@raven/ui/itemStatus` (the scores' words, Watched's words and the marks' tones every Raven shows) and `@raven/ui/warmUp` (`useWarmUp`). Its `headless` entry reaches `react-router-dom`, which this project does not install. TypeScript finds them through the member's own `node_modules`.
- **`metro.config.ts` chains onto the CLI's resolver.** The React Native CLI's `resolveRequest`, which sends `react-native` to `@amazon-devices/react-native-kepler`, lives in `getDefaultConfig`'s result, and a project's own `resolveRequest` replaces it in the merge. The `@/` alias hands every request on to it; without that the bundle pulls upstream React Native's iOS and Android modules and fails.

## Pins

- `@amazon-devices/react-native-kepler` `4.0.2` (React Native 0.83.0), `@amazon-devices/react-native-w3cmedia` `2.3.5`, `@amazon-devices/kepler-cli-platform` `0.22.14`, `@react-native-community/cli` `20.0.0`, and `@react-native/*` `0.83.0`, the versions `vega project generate` and `vega project install` picked for the helloWorld template. A bump moves them together.
- `device/vega-sdk-requirements.json` pins the Vega SDK. The `vega` command reads it anywhere under `device/` and says when that version is not installed (`vega sdk install` installs it), and CI installs the version it names.

## Entry

- **The Vega CLI bundles only an `index.js` at the project's root.** The repo holds no `.js` file, so `build:entry` (`scripts/writeEntry.ts`) writes `device/index.js`, which sets the server origin and imports `src/main.ts`, and git ignores it. Metro reads `metro.config.ts` itself.
- **The server comes from `RAVEN_VEGA_BYPASS_ORIGIN` at build time.** `build:entry` writes it into `globalThis.RAVEN_BYPASS_ORIGIN`, and `src/server/server.ts` reads it. A build without one shows the sign-in placeholder; device sign-in comes later.
- **`src/main.ts` imports `@raven/native/polyfills` first.** Vega's Hermes lacks `Intl.DisplayNames`, `Intl.RelativeTimeFormat` and `toSorted`, which `@raven/core` calls at load; without them the app hangs on a black screen with no log line. The polyfills need `@babel/plugin-transform-class-static-block`, which `device/babel.config.json` adds to the preset (Babel 7, matching `@babel/core`).

## Types and rendering

- **`react-native` types are Kepler's.** `device/tsconfig.json` maps `react-native` to `@amazon-devices/react-native-kepler/types`, which add `focused`, `useTVEventHandler` and the rest of the TV surface.
- **A map of components keyed by a union renders through `createElement`.** JSX loses the link between a key and its props, so `createElement(MAP[kind], props)` stands where `<View {...props} />` would not typecheck.

## Streams

- **Home tells the owner who is streaming.** Its top row has Streams beside Requests for the owner, with a round count while anyone streams, and the "3 streaming" pill at its far end; both open `StreamsScreen`, core's `streamCardsOf` as cards with Stop. The line under that page's title counts people (core's `streamsLineOf`), so it goes while only downloads run. `usePeopleStreaming` and `useLiveStreams` (`src/queries/queries.ts`) ask only for the owner, only while their screen is on top (the router mounts no other, so never under the player) and only while Raven is the app on the TV (`useIsAppActive`). Until device sign-in lands no build has an owner, so none of it shows yet.

## Requests

- **A shelf's heading on Discover opens the shelf's own page.** `Shelf`'s `link` makes its name a button (the press as wide as the shelf, so Up from any card meets it), and `RequestShelfScreen` shows every title of it, seven to a row, over `useUpcomingShelf`. The next page is read as the remote comes within two rows of the end (`isEndNear`, `src/requests/shelfRows.ts`), and again while hiding the requested titles leaves the end in reach; one that fails is asked for again by the remote's next move, so no button comes and goes under it.
- **The remote stays put as more arrive.** A row's key is its first card's alone (`shelfRowsOf`), never `FlatList`'s `numColumns`, whose row key joins every card in it and so draws the short last row, and the card the remote is on, afresh once the next page fills it. Opening a title keeps the card's key on the stack (the screen's `leftFrom`), so Back opens on that card. Hide requested is one choice for every shelf (`useRequestsFilter`), as on the web and the device app, but kept only until Raven is closed: this app has no storage that lasts across launches.
- **The remote is on a whole card, not its poster.** Vega scrolls only until what has the focus is on screen, so `PosterCard` takes the name, the day, the scores and the line as children inside its press; beside it, they would stay under the screen's edge in every row but the first.
- **A review score is never plain text.** Every poster on Requests is a `RequestPoster`, one size on every page (`REQUEST_POSTER`, `REQUEST_CARD`): its name, the day it comes out (`ReleaseDate`), its scores in a `RatingStrip` (each a quarter of the card, nothing for a title with none), its notes, then where its request stands on a line of its own behind a dot in its colour (`STANDING_TONES`), as the web's card and the device app's have it. A title's own page has the panel a library's title has (`ScoresPanel`). A card's notes are core's (`RequestTitleCard`'s `notes`, or `requestNotesOf` on My requests), and none of them holds a day, a score or the status.

## Playback

- **The Vega Virtual Device does not decode AC-3.** H.264, HEVC, MP4, MKV and HLS play; AC-3 or E-AC-3 audio stalls, in MKV, MP4 and the server's HLS alike. The fixture's movie and Low Tide carry AC-3, so the end to end suite plays High Water (MP4, H.264, AAC). Real Fire TV hardware passes AC-3 through.
- **Play is readied before it is pressed.** `PlayRow` (`ItemScreen.tsx`) has `warmVideo` (`src/player/warmUp.ts`) plan the video once the page has stood a moment and open the first stream's master with `?prepare=` (`warmUps.ts`, over core's `warmLedgerFor`); `PlayerScreen` claims it with `?prepared=` and opens the stream at its resume point (`?start=`, `apps/raven/docs/playback.md`). A direct play readies nothing. The player plays the next episode or film once one ends (`src/player/upNext.ts`: the server's `nextInSessionQuery` for the session, `replace` on the stack) and readies it from the credits on (`isAtCreditsOf` over `markersQuery`), through the same `useVegaWarmUp` the page uses.
- **The player's times are in Young Serif,** as in every Raven player (`DISPLAY_FONT`, `src/theme/tokens.ts`). Vega OS finds a font in `device/assets/fonts` by its file's name, which must be the family's, space and all: `Young Serif.ttf`, a copy of the device app's `YoungSerif.ttf`.
- **The remote seeks by the TVs' rules.** `remoteSeekFor` (`src/player/remoteSeek.ts`, tested under bun over a stand-in video) takes every remote event of the player. Left, Right and the skip buttons skip as they come up by core's ladder (`stepSkip`: 10 seconds, then 20 and 30), and Left or Right held past `HOLD_AFTER_MS` runs the playhead from 2× up to 6× (core's `runHold`) over a paused picture, seeking once as the key comes up and playing on only if the video was playing. `SeekOverlay` shows both along the foot of the picture: "+10" or "4×", the time and the line. A hold also stands `FilmStrip` over them, a strip of the video's own frames as the other TVs show (core's `filmStripOf`), once the server has made some (`useFilm`, asked for as the video opens; `apps/raven/docs/thumbnails.md`). Vega repeats a held key's down event, which is ignored.
- **Use a release build for screenshots and the suite.** A debug build overlays LogBox warnings, one of them a `forwardRef` warning from a library.

## Running on the virtual device

- `vega virtual-device start`, then `bun run build:debug` (or `build:e2e`) and `vega run-app device/build/aarch64-release/vega-device_aarch64.vpkg`. `vega device start-port-forwarding -p 8490 -f false` makes the Mac's fixture reachable on the device's loopback.
- **`vega device start-log-stream` stops when `run-app` reinstalls the app.** Start it again after each install. JavaScript logs carry the tag `[KeplerScript-JavaScript]`.

## End to end

- **`e2e` drives the app through Vega's Appium driver**, `@amazon-devices/appium-vega-driver`, with WebdriverIO and bun's test runner (`device/e2e`). It expects the fixture server on 8490 (`bunx nx run @raven/server:serve:fixture` with `RAVEN_FIXTURE_PORT=8490`) and a running virtual device.
- **The driver lives in `APPIUM_HOME` (`~/.appium`), outside the repo.** It bundles a package npm does not serve, so Bun cannot install it; the suite installs it through `appium driver install --source=npm` the first time. Appium run with the device folder as its home writes a `package-lock.json` and a caret range there.
- **The driver runs the SDK's `vda` by name and names the device `vda://<serial>`**, the serial `vda devices` lists (`emulator-5554` for the virtual device, not the `vega device list` id). The suite puts `vda`'s folder on Appium's `PATH`; `VEGA_E2E_DEVICE` names another device.
- **Vega's page source lists only what is on screen.** A shelf further down Home is found after the remote scrolls to it, and XPath matches text as `//*[text="..."]`.
- **Appium's log goes to `device/build/appium.log`.** A pipe nobody reads closes, and Appium dies writing to it.
