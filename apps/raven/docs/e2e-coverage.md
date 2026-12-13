# Raven's end to end coverage, app by app

Which features each Raven app's end to end suite exercises, so the gaps show at a glance. A row is a feature some suite tests, or one the apps have that no suite tests yet; a column is an app. It covers Raven's video apps only: Wren, Raven's music app, has a table of its own, [Wren's end to end coverage](../../wren/docs/e2e-coverage.md), and Sparrow has none. It lists what the suites run, not what unit tests cover.

Read on 2026-12-12 from the suites themselves. A new end to end test, or a new app, changes this table: update it in the same change.

| Mark | Meaning |
| :-: | --- |
| ✅ | The app's suite tests it |
| ⚠️ n | Tested with a caveat, or the app does not have the feature yet: note n under the table |
| ❌ | The app has the feature, or should, and no end to end test covers it |
| ➖ | Does not apply to that app |

## The suites

| App | Suite | Driven by | Runs in CI, on main once a pull request merges |
| --- | --- | --- | --- |
| Web | `apps/raven/web/e2e`, every `*.e2e.ts` | Playwright in Google Chrome, against `@raven/server`'s fixture | 🌐 E2E Raven web |
| Raven macOS | `apps/raven/desktop/e2e`, all but `windowsChrome.e2e.ts` | Playwright driving Electron, against a stand-in server | 🎬 E2E Raven Mac desktop |
| Raven Windows | `apps/raven/desktop/e2e`, all but `hardened.e2e.ts` (note 24) | Playwright driving Electron, against a stand-in server | 🎬 E2E Raven Windows desktop |
| iPhone | `apps/raven/app/e2e`, the flows not tagged `dpad` or `ipad` | Maestro on an iPhone simulator | 🎬 E2E Raven iPhone |
| iPad | `apps/raven/app/e2e`, the flows not tagged `dpad`: the iPhone's and those tagged `ipad` | Maestro on an iPad simulator | 🎬 E2E Raven iPad |
| Android phone | `apps/raven/app/e2e`, the flows tagged `touch` | Maestro on an Android phone emulator | 🎬 E2E Raven Android phone |
| Android TV | `apps/raven/app/e2e`, the flows not tagged `touch` or `ipad` | Maestro on an Android TV emulator, with the remote's keys | 🎬 E2E Raven Android TV |
| Apple TV | `apps/raven/app/tvos-e2e` | XCUITest pressing the Siri Remote | 🎬 E2E Raven Apple TV |
| Vega OS | `apps/raven/vega/device/e2e` | Appium's Vega driver and WebdriverIO under bun's test runner, on the Vega Virtual Device, against `@raven/server`'s fixture | None: CI has no Vega SDK, so `bunx nx run @raven/vega:e2e` runs only on a Mac that has it |

Every flow under `apps/raven/app/e2e` but `signIn.yaml` carries a tag, `touch`, `dpad` or `ipad`, so the iPhone, the iPad and the Android phone run the same flows, the iPad adds the `ipad` ones, and Android TV runs the `dpad` ones. `signIn.yaml` has none and every other flow starts with it.

## Coverage

| Feature | Web | Raven macOS | Raven Windows | iPhone | iPad | Android phone | Android TV | Apple TV | Vega OS |
| --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **Signing in** | | | | | | | | | |
| Sign in with an email and a password (note 1) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ⚠️ 18 |
| Sign out | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 18 |
| Stay signed in across a relaunch | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Open straight onto the server with no account | ✅ | ➖ | ➖ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| A TV shows its sign-in code and QR code, and signs in once the code is approved (note 1) | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ | ✅ | ✅ | ⚠️ 18 |
| An iPad's sign-in shows a code to scan beside the form | ➖ | ➖ | ➖ | ➖ | ✅ | ➖ | ➖ | ➖ | ➖ |
| Approve a TV's sign-in from its code, typed or carried in the QR code's link (note 1) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
| The camera reads a TV's QR code, and the TV is approved with nothing typed | ❌ | ⚠️ 13 | ⚠️ 13 | ⚠️ 12 | ⚠️ 12 | ✅ | ➖ | ➖ | ➖ |
| Sign up, reset a password, and wait on the pending page | ❌ | ❌ | ❌ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| **Home** | | | | | | | | | |
| Home shows a shelf for each library | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Hero steps to the next title and opens it | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Hero's Play plays its title | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ⚠️ 18 |
| A title played part way appears under Continue watching | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Binge list: add a show, play from its card, take it off | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ⚠️ 18 |
| The side menu, or a phone's More sheet, leads to the app pages | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 18 |
| Back returns the focus to the card a page was opened from | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ | ✅ | ✅ | ✅ |
| **Browsing** | | | | | | | | | |
| A library opens on its grid | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 18 |
| A library sorts by its own fields | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 23 | ⚠️ 18 |
| A library reopens on the sort it was left in | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| A library lists a title in progress under In progress | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ⚠️ 18 |
| Libraries page lists every library, and each opens | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 18 |
| A film's page opens with Play | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Show to season to episode | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Mark watched and take the mark off | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 18 |
| Favourite a title and remove it | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ⚠️ 18 |
| Search every library | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ⚠️ 18 |
| Search that finds nothing says so | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ⚠️ 18 |
| Search one library from its own box | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
| Coming soon: held titles and requesting one | ✅ | ❌ | ❌ | ⚠️ 21 | ⚠️ 21 | ⚠️ 21 | ⚠️ 21 | ❌ | ⚠️ 18 |
| Settings tabs, and a preference kept across a reload or relaunch | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 23 | ⚠️ 18 |
| A locked library asks for the PIN and opens for the owner | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| An address that leads nowhere offers the way home | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| **Video playback** | | | | | | | | | |
| Play a film | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 17 |
| Pause and play | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 5 | ⚠️ 17 |
| Skip back and forward ten seconds | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 5 | ⚠️ 17 |
| Back to the start | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 5 | ⚠️ 18 |
| Resume from where it stopped | ⚠️ 19 | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 19 | ⚠️ 5 | ⚠️ 17 |
| Next video | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ⚠️ 18 |
| Previous video | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Skip intro | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Subtitles on and off | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 20 | ❌ | ⚠️ 18 |
| Switch subtitle track | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ⚠️ 18 |
| Switch audio track | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ⚠️ 18 |
| A track pick is remembered for the next play | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Switch quality | ✅ | ⚠️ 10 | ⚠️ 10 | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Queue menu lists the session and plays a pick | ✅ | ✅ | ✅ | ⚠️ 9 | ⚠️ 9 | ⚠️ 9 | ⚠️ 9 | ⚠️ 9 | ⚠️ 9 |
| Autoplay rolls on to the next video at the end | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Autoplay off holds at the end | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Shuffle on and off inside the player | ✅ | ✅ | ✅ | ⚠️ 9 | ⚠️ 9 | ⚠️ 9 | ⚠️ 9 | ⚠️ 9 | ⚠️ 9 |
| Playback info, or the video info overlay | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Player keyboard shortcuts | ✅ | ✅ | ✅ | ➖ | ❌ | ➖ | ➖ | ➖ | ➖ |
| Leaving the player returns to the page it was opened from | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Music** | | | | | | | | | |
| A music library opens on its albums | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 18 |
| Play a track from its album | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ⚠️ 18 |
| Pause or stop the music | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ⚠️ 18 |
| The mini-player or strip opens Now Playing | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ❌ | ⚠️ 18 |
| The mini-player's or strip's X stops the music and takes it away | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ❌ | ⚠️ 18 |
| Next track, and the queue rolling on to it | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Make a playlist and add a track to it | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| The equalizer marks the playing track's playlist row and the mini-player | ✅ | ❌ | ❌ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| The equalizer's bars follow the sound and stop on a pause | ❌ | ✅ | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| `/design` shows the equalizer at its three sizes | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| A held cover opens the music's menu: its album and its artist | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
| Clear the queue from Up next | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| **Downloads and offline** | | | | | | | | | |
| Download a video | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
| Download a whole season, with the count of what is left | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ➖ | ➖ | ➖ |
| Download an album or a playlist | ➖ | ❌ | ❌ | ❌ | ❌ | ❌ | ➖ | ➖ | ➖ |
| Pause and resume a download | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ➖ | ➖ | ➖ |
| Delete a download | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
| A download survives a reload or relaunch | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
| A download carries on while a phone or tablet puts the app away, and is whole once it is brought back | ➖ | ➖ | ➖ | ⚠️ 25 | ⚠️ 25 | ⚠️ 25 | ➖ | ➖ | ➖ |
| Play a download with no server or network | ✅ | ✅ | ✅ | ⚠️ 22 | ⚠️ 22 | ⚠️ 22 | ➖ | ➖ | ➖ |
| A position saved offline reaches the server later | ➖ | ✅ | ✅ | ❌ | ❌ | ❌ | ➖ | ➖ | ➖ |
| A watched download deletes itself | ➖ | ✅ | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| A `raven://download` link from outside starts a download | ➖ | ✅ | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| **Desktop shell** | | | | | | | | | |
| Plays through the built-in player when mpv is off | ➖ | ✅ | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| mpv stays responsive, refuses forged commands, quits cleanly | ➖ | ✅ | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| Security baseline: CSP, bridge, Host check, file grants | ➖ | ✅ | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| Release check against GitHub | ➖ | ✅ | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| Logs hold the launch marks and never a secret | ➖ | ✅ | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| Help menu copies diagnostics | ➖ | ✅ | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| Sound output choice kept across a relaunch | ➖ | ✅ | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| Launch time and idle memory budgets | ➖ | ✅ | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| mpv plays under macOS's hardened runtime | ➖ | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| The page draws the window controls, and calls the computer a PC | ➖ | ➖ | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| A `raven://` link given as a launch argument opens, in a Raven already running too | ➖ | ➖ | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |

## Notes

1. Sign-in and a TV's code are tested against a stand-in Supabase project, never the real one: the fixture server's own (`@raven/server`'s `e2e/fixtureAccounts.ts`) for the web, the device app and the Apple TV, and the desktop suite's fake Auth on the loopback (`fixtureAuth.ts`). The fixture is accountless until a test asks it to offer its account, and each test puts it back. No test runs a TV and its approver together: a TV's test approves its code through the stand-in's own route, as a phone would, and an approver's test asks the stand-in, as the TV would, whether the approval reached it.
5. Apple TV tests pausing, the ten second skips, starting over and resuming only in `DevicePlaybackTests.swift`, which needs a real Apple TV, a real server and `RAVEN_DEVICE_MEDIA_IDS`. The CI run on the simulator skips it, so of these CI covers only that the film's page offers Resume once it was played.
9. The device app and Raven on Vega OS have no Queue menu and no shuffle inside their players yet, so here the gap is the feature as well as its test. The device app's player has had a Previous since a library's Shuffle became a queue; no flow presses it.
10. mpv plays the original file, so Raven offers no other quality. The desktop suite asserts exactly that: the Playback menu names direct play and holds no choice.
12. A simulator has no camera, so on the iPhone and the iPad `scanTvCode.yaml` checks only that the camera's view opens once allowed and that the typed code is offered once refused. The Android phone emulator's camera faces a TV's QR code on its virtual scene's wall, so there `approveTvCode.yaml` reads the code, approves it and checks the TV's claim.
13. The security spec checks the page is granted the camera and refused the microphone; nothing scans a code there. `account.e2e.ts` approves a typed code only.
17. The Vega Virtual Device decodes no AC-3 and the fixture's film carries it, so Raven on Vega OS plays an episode, High Water. What it plays, where it pauses, how far a skip moves it and where it resumes are all read from the spot the server saved, never from the player's screen, which is only checked to hold no page's words and no failure. The cards on the way to the episode are pressed through Appium, not with the remote's Select.
18. Raven on Vega OS has only Home, the title pages and a player that plays, pauses and skips ten seconds, with a placeholder where sign-in will be. The feature is missing as well as its test. With no sign-in, no test of a TV's QR code is possible there yet.
19. The test checks that the title's page, and Home, offer to resume from the spot; nothing presses Resume and reads where the video then starts.
20. Android TV checks what the subtitle picker says, Off, then English, then Off again; it reads no line off the picture, which ExoPlayer draws there.
21. The flow lists Coming soon and opens a title's page on its request button, greyed out for a title the downloader already holds. It never requests one: a request cannot be taken back and every lane shares the one fixture.
22. `downloadPlay.yaml` plays the downloaded film from its file on the device with the server still in reach. No flow cuts the network or stops the server first.
23. Apple TV checks that a library shows its Sort and that Settings opens each of its tabs. It never changes the sort, and changes no setting to see it kept.
24. The specs added on 2026-12-06 (`account`, `library`, `musicPages`, `settings`, `viewing`, and the changes to `controls` and `web`) have run on macOS only. The Windows lane picks them all, but its job runs on main, so their marks in the Windows column stand on the macOS run until that job has passed with them.
25. `downloadAway.yaml` presses Download, puts the app away with the Home key at once, holds it there twenty seconds and brings it back without a relaunch, then waits for Downloaded and finds no Retry. Nothing reads the download's progress before Home or after it, so the flow proves the film is whole after a trip away, not that it moved on while the app was away: the fixture's film is small, and on the Android phone, which fetches the original with no copy to wait on, it may be whole before Home is pressed.

## The widest gaps

- **Raven on Vega OS is three screens, and CI runs none of its tests.** It has no sign-in, so no account, no QR code, no library page, no search and no settings; its player has no subtitles, audio pick or next. What it has is tested on a Mac with the Vega SDK alone, and its playback only through the server's saved spot.
- **Signing a TV in by its QR code is tested on each side, never across.** Both TVs show a code and sign in once the stand-in approves it; the web, Raven on the desktop and the phones approve a code the stand-in made up. No run has a real TV's code approved by a real phone or page, and only the Android phone reads a QR code with a camera.
- **No suite stays signed in but Raven on the desktop's.** The web, every phone and tablet and both TVs sign in, and none relaunches to see the account still there. Sign-up, password reset and the pending page are tested nowhere, and neither TV types an email and a password.
- **Apple TV's player is untested in CI past starting a film.** Pause, the skips and resuming need a real Apple TV; subtitles, audio, next and search have no test at all, though Android TV, which shares the chrome, has them.
- **Resuming is only offered, not done, on the web and Android TV.** Both check the Resume button and its spot. Only Raven on the desktop and the touch flows press it and read where the video starts.
- **Previous, skip intro, autoplay at the end, quality and a remembered track pick are web and desktop only.** Every device app has all five.
- **A phone's downloads are thin.** One film downloads, plays with the server up, comes back whole from a trip away from the app, is still there after a relaunch, and is deleted. A season, an album, a pause, a position saved offline and playing with no network are untested on the iPhone, the iPad and the Android phone, and the trip away never shows the download moving while the app is put away.
- **A locked library's PIN is tested nowhere,** since every fixture is accountless or has no PIN.
- **Music stops at one track.** Every app with music but the Apple TV plays one track and pauses it. No suite presses Next, lets the queue roll on, makes a playlist or downloads an album; Wren's suites do, in [its own table](../../wren/docs/e2e-coverage.md). The mini-player's X, which stops the music, is pressed on the web, the phones, the iPad and Android TV, and never inside Raven on the desktop's window or on the Apple TV, which draw the same X.
- **Raven on the desktop skips a few pages the web tests.** Libraries, a library's In progress, a library's own search box, Coming soon, the hero and Binge are never driven inside its window.
- **Binge is Android TV only,** though every app but Raven on Vega OS has it.
