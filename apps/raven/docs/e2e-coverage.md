# Raven's end to end coverage, app by app

Which features each Raven app's end to end suite exercises, so the gaps show at a glance. A row is a feature some suite tests, or one the apps have that no suite tests yet; a column is an app. It covers Raven's video apps only: Wren, Raven's music app, has a table of its own, [Wren's end to end coverage](../../wren/docs/e2e-coverage.md), and Sparrow has none. It lists what the suites run, not what unit tests cover.

Read on 2026-12-26 from the suites themselves, and again on 2026-12-31 for Settings alone. A new end to end test, or a new app, changes this table: update it in the same change.

| Mark | Meaning |
| :-: | --- |
| ✅ | The app's suite tests it |
| ⚠️ n | Tested with a caveat, or the app does not have the feature yet: note n under the table |
| ❌ | The app has the feature, or should, and no end to end test covers it |
| ➖ | Does not apply to that app |

## The suites

| App | Suite | Driven by | Runs in CI, on main once a pull request merges |
| --- | --- | --- | --- |
| Web | `apps/raven/web/e2e`, every `*.e2e.ts` | Playwright in Google Chrome, against `@raven/server`'s fixture | 🌐 E2E Raven web, which a pull request runs too |
| Raven macOS | `apps/raven/desktop/e2e`, all but `windowsChrome.e2e.ts` | Playwright driving Electron, against a stand-in server | 🎬 E2E Raven Mac desktop |
| Raven Windows | `apps/raven/desktop/e2e`, all but `hardened.e2e.ts` | Playwright driving Electron, against a stand-in server | 🎬 E2E Raven Windows desktop |
| iPhone | `apps/raven/app/e2e`, the flows not tagged `dpad` | Maestro on an iPhone simulator | 🎬 E2E Raven iPhone |
| iPad | `apps/raven/app/e2e`, the flows not tagged `dpad`, as on the iPhone | Maestro on an iPad simulator | 🎬 E2E Raven iPad and 🎬 E2E Raven iPad player |
| Android phone | `apps/raven/app/e2e`, the flows tagged `touch` | Maestro on an Android phone emulator | 🎬 E2E Raven Android phone and 🎬 E2E Raven Android phone player |
| Android TV | `apps/raven/app/e2e`, the flows not tagged `touch` | Maestro on an Android TV emulator, with the remote's keys | 🎬 E2E Raven Android TV and 🎬 E2E Raven Android TV player |
| Apple TV | `apps/raven/app/tvos-e2e` | XCUITest pressing the Siri Remote | 🎬 E2E Raven Apple TV |
| Vega OS | `apps/raven/vega/device/e2e` | Appium's Vega driver and WebdriverIO under bun's test runner, on the Vega Virtual Device, against `@raven/server`'s fixture | None: CI builds the app but has no Vega Virtual Device, so `bunx nx run @raven/vega:e2e` runs only on a Mac that has one |

Every flow under `apps/raven/app/e2e` but `signIn.yaml` carries a tag, `touch` or `dpad`, so the iPhone, the iPad and the Android phone run the same flows, and Android TV runs the `dpad` ones. `signIn.yaml` has none and every other flow starts with it. A flow that plays video is tagged `player` too, which puts it in the player suite of an iPad and of each Android device.

These suites last ran on 2026-12-24, from the working tree of the branch that added the streaming, Requests and library Downloads tests, on hidden simulators and emulators on a Mac. Those are local passes, not CI's. Every flow passed on the iPhone, the iPad, the Android phone and Android TV, all 65 of the web's tests passed, and so did the Apple TV's `RemoteFlowTests`, `StreamsTests` and `SignInByCodeTests`, while its two `DevicePlaybackTests` skipped themselves (note 5). The two TVs passed once `layouts/focus.ts` was fixed: a press of the remote soon after Back was undone. Raven on the desktop and Raven on Vega OS were not run. Of the desktop suite only what that branch adds was then still to run (note 40): on main, CI's Windows job ran its 84 tests and passed on 2026-12-23, and the Mac job has passed too.

On 2026-12-31 Settings was rebuilt around its sections on every app, and its tests were rewritten with it. Of the suites only Raven on macOS's was run for that change, on a Mac, and it passed. The changed tests of the web, Raven on Windows, the iPhone, the iPad, the Android phone, Android TV, the Apple TV and Raven on Vega OS have not run yet. On the phones, the iPad and Android TV that includes the player flows that first go to Settings to keep the controls up for ten seconds. The Settings marks of those apps say what the tests check, not that they passed.

## Coverage

| Feature | Web | Raven macOS | Raven Windows | iPhone | iPad | Android phone | Android TV | Apple TV | Vega OS |
| --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **Signing in** | | | | | | | | | |
| Sign in with an email and a password (note 1) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ⚠️ 18 |
| Sign out | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 18 |
| Stay signed in across a relaunch | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ⚠️ 18 |
| Open straight onto the server with no account | ✅ | ➖ | ➖ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| A TV shows its sign-in code and QR code, and signs in once the code is approved (note 1) | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ | ✅ | ✅ | ⚠️ 18 |
| A phone's, an iPad's or a computer's sign-in shows one code to scan with the form (note 48) | ✅ | ❌ | ❌ | ⚠️ 48 | ⚠️ 48 | ⚠️ 48 | ➖ | ➖ | ➖ |
| Approve a TV's sign-in from its code, typed or carried in the QR code's link (note 1) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
| The camera reads a TV's QR code, and the TV is approved with nothing typed | ❌ | ⚠️ 13 | ⚠️ 13 | ⚠️ 12 | ⚠️ 12 | ✅ | ➖ | ➖ | ➖ |
| Sign up, reset a password, and wait on the pending page | ❌ | ❌ | ❌ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| **Home** | | | | | | | | | |
| Home shows a shelf for each library | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Hero steps to the next title and opens it | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Hero's Play plays its title | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ⚠️ 18 |
| A title played part way appears under Continue watching | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Binge list: add a show, play from its card, take it off | ⚠️ 32 | ❌ | ❌ | ⚠️ 32 | ⚠️ 32 | ⚠️ 32 | ✅ | ❌ | ⚠️ 26 |
| The side menu, or a phone's More sheet, leads to the app pages | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 18 |
| Back returns the focus to the card a page was opened from | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ | ✅ | ✅ | ✅ |
| **Browsing** | | | | | | | | | |
| A library opens on its grid | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 18 |
| A library sorts by its own fields | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 23 | ⚠️ 18 |
| A TV library narrows by its Filter, turns its sort round and jumps by its rail | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ | ✅ | ❌ | ⚠️ 18 |
| A library reopens on the sort it was left in | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| A library lists a title in progress under In progress | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ⚠️ 18 |
| A library's toolbar makes its cards smaller or larger, and the library keeps its size | ❌ | ❌ | ❌ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| A title with more than one file lists each under Versions with its own progress | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| A show opened from one library keeps that library through its seasons, its episodes, Back and Play | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| The keys 1 to 4 open the side menu's first four pinned libraries | ❌ | ❌ | ❌ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| Libraries page lists every library, and each opens | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 18 |
| A film's page opens with Play | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Show to season to episode | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Mark watched and take the mark off | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 27 |
| Favourite a title and remove it | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 31 | ⚠️ 26 |
| Rate a title from Your rating: give it a rating and take it back | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 27 |
| The status panel's cells say where each mark stands: the rating's ring or Rate, Watched as None, Some, All, No or Yes, Binging as On or Off | ⚠️ 28 | ⚠️ 28 | ⚠️ 28 | ⚠️ 28 | ⚠️ 28 | ⚠️ 28 | ⚠️ 28 | ⚠️ 28 | ⚠️ 28 |
| The scores panel shows each review score a title has, from one to four | ⚠️ 29 | ❌ | ❌ | ⚠️ 29 | ⚠️ 29 | ⚠️ 29 | ⚠️ 29 | ❌ | ⚠️ 29 |
| A film or episode under way wears its bar on the picture, its percentage in the Watched cell and the time left beside its buttons | ⚠️ 30 | ⚠️ 30 | ⚠️ 30 | ✅ | ✅ | ✅ | ⚠️ 30 | ⚠️ 30 | ⚠️ 27 |
| A watched film or episode wears the check on its picture, and its Watched cell says Yes | ⚠️ 30 | ⚠️ 30 | ⚠️ 30 | ✅ | ✅ | ✅ | ❌ | ❌ | ⚠️ 30 |
| At a tablet's portrait width a title's picture sits beside its title | ✅ | ❌ | ❌ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| A library's rail stays in sight as its page scrolls, and a show's and a season's actions stay inside a window of any width | ✅ | ❌ | ❌ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| Search every library | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Search by an actor's or director's name (note 49) | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Search that finds nothing says so | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Search one library from its own box | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
| Studios, from the menu, has a tile for each studio, and one opens on its titles (note 46) | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 18 |
| Search the studios, and sort them by name either way | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Step from a studio to the next in its place, and one Back returns to the wall of studios | ✅ | ❌ | ❌ | ⚠️ 45 | ⚠️ 45 | ⚠️ 45 | ✅ | ✅ | ⚠️ 18 |
| A studio's All studios goes to the wall, and its Close to the page the studios were opened from | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ⚠️ 18 |
| A title opened from a studio leads back to it by its name | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ⚠️ 18 |
| A title's page leads to its studio, by More from | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| A library's Studios tab lists its own studios alone, and opens one | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| A studio's Play something plays one of its titles | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ❌ | ⚠️ 18 |
| A title's page shows more of its studio's titles under Also from | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Requests: held titles and requesting one | ✅ | ❌ | ❌ | ⚠️ 21 | ⚠️ 21 | ⚠️ 21 | ⚠️ 21 | ⚠️ 36 | ⚠️ 21 |
| A Requests section's heading opens the section's own page, which reads more titles by itself on the way down (note 43) | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 34 |
| Hide requested leaves out of a section's page what is asked for already, and shows it again (note 42) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| A title on Requests that is out wears its review scores on its card, and its own page shows them all | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ⚠️ 36 | ⚠️ 34 |
| Requests' posters stay large at every window width, two across a phone's, and nothing scrolls sideways | ✅ | ❌ | ❌ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| Settings opens its sections, and keeps a preference across a reload or relaunch (note 50) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 23 | ⚠️ 51 |
| The owner's sections of Settings (Streaming, Library, Remote access and Users) open, and save a change | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Settings' Servers and libraries adds a server, switches to it and pins libraries | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| A locked library asks for the PIN and opens for the owner | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Edit images: the owner changes a title's poster, backdrop or logo, and anyone else is offered none | ❌ | ❌ | ❌ | ⚠️ 33 | ⚠️ 33 | ⚠️ 33 | ⚠️ 33 | ❌ | ⚠️ 18 |
| An address that leads nowhere offers the way home | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| **Who is streaming** | | | | | | | | | |
| Whoever manages the server sees how many people are streaming, in the page's corner and on the menu, and both go once nobody is (note 35) | ✅ | ❌ | ❌ | ✅ | ⚠️ 38 | ✅ | ✅ | ✅ | ⚠️ 37 |
| Streams lists what is playing and on which device | ⚠️ 35 | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 37 |
| Stop on Streams ends a stream (note 39) | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 37 |
| A member is never told that anyone is streaming, and is offered no Streams | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 37 |
| **Video playback** | | | | | | | | | |
| A title's page readies the video its Play opens, and Play starts on the readied session | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Play a film | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 17 |
| Pause and play | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ 47 | ⚠️ 17 |
| On a touch screen a tap on the picture brings back the controls once they have gone, and under them plays or pauses | ❌ | ➖ | ❌ | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
| Skip back and forward ten seconds | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 5 | ⚠️ 17 |
| A skip shows how far it went, +10 or -10, and quick presses the same way go further | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Left or Right held on a TV's remote runs the video back or on, and it then plays on or stays paused as it was | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ | ❌ | ✅ 47 | ❌ |
| A held key shows its speed, 2× to 6×, and a strip of the video's own frames | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ | ❌ | ❌ | ❌ |
| Back to the start | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 5 | ⚠️ 18 |
| Resume from where it stopped | ⚠️ 19 | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 19 | ⚠️ 5 | ⚠️ 17 |
| From the credits on, the player readies the next episode or film | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Next video | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ⚠️ 18 |
| Previous video | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Skip intro | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Subtitles on and off | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 20 | ❌ | ⚠️ 18 |
| Switch subtitle track | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ⚠️ 18 |
| Switch audio track | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ⚠️ 18 |
| A track pick is remembered for the next play | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Switch quality | ✅ | ⚠️ 10 | ⚠️ 10 | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Queue menu lists the session and plays a pick | ✅ | ✅ | ✅ | ⚠️ 9 | ⚠️ 9 | ⚠️ 9 | ⚠️ 9 | ⚠️ 9 | ⚠️ 9 |
| Autoplay rolls on to the next video at the end | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Autoplay off holds at the end | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Shuffle on and off inside the player | ✅ | ✅ | ✅ | ⚠️ 9 | ⚠️ 9 | ⚠️ 9 | ⚠️ 9 | ⚠️ 9 | ⚠️ 9 |
| Repeat plays the video once more or always, and holds back what is up next | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ➖ | ➖ | ➖ |
| Playback info, or the video info overlay | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Player keyboard shortcuts | ✅ | ✅ | ✅ | ➖ | ❌ | ➖ | ➖ | ➖ | ➖ |
| Leaving the player returns to the page it was opened from | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Music** | | | | | | | | | |
| A music library opens on its albums | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 18 |
| Play a track from its album | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 18 |
| Pause or stop the music | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 44 | ⚠️ 18 |
| The mini-player or strip opens Now Playing | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ❌ | ⚠️ 18 |
| The mini-player's or strip's X stops the music and takes it away | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ 18 |
| Next track, and the queue rolling on to it | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| Make a playlist and add a track to it | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| The equalizer marks the playing track's playlist row and the mini-player | ✅ | ❌ | ❌ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| The equalizer's bars follow the sound and stop on a pause | ❌ | ✅ | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| `/design` shows the equalizer at its three sizes | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| A held cover opens the music's menu: its album and its artist | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
| A song's menu repeats it, and an album's page repeats the album, once or always | ❌ | ❌ | ❌ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| Clear the queue from Up next | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 18 |
| **Downloads and offline** | | | | | | | | | |
| Download a video | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
| Download a whole season, with the count of what is left | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ➖ | ➖ | ➖ |
| Download an album or a playlist | ➖ | ❌ | ❌ | ❌ | ❌ | ❌ | ➖ | ➖ | ➖ |
| Pause and resume a download | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ➖ | ➖ | ➖ |
| Delete a download | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
| A library lists its own Downloads page while one of its titles is on the device, and the page goes with the last of them (note 41) | ✅ | ⚠️ 40 | ⚠️ 40 | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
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

1. Sign-in and a TV's code are tested against a stand-in Supabase project, never the real one: the fixture server's own (`@raven/server`'s `e2e/fixtureAccounts.ts`) for the web, the device app and the Apple TV, and the desktop suite's fake Auth on the loopback (`fixtureAuth.ts`). The fixture is accountless until a test asks it to offer its account, and each test puts it back. The server's fixture makes that account the owner's where the offer asks for it, which only the streaming tests do. No test runs a TV and its approver together: a TV's test approves its code through the stand-in's own route, as a phone would, and an approver's test asks the stand-in, as the TV would, whether the approval reached it.
5. Apple TV tests the ten second skips, starting over and resuming only in `DevicePlaybackTests.swift`, which needs a real Apple TV, a real server and `RAVEN_DEVICE_MEDIA_IDS`. The CI run on the simulator skips it, so of these CI covers only that the film's page offers Resume once it was played.
9. The device app and Raven on Vega OS have no Queue menu and no shuffle inside their players yet, so here the gap is the feature as well as its test. The device app's player has had a Previous since a library's Shuffle became a queue; no flow presses it.
10. mpv plays the original file, so Raven offers no other quality. The desktop suite asserts exactly that: the Playback menu names direct play and holds no choice.
12. A simulator has no camera, so on the iPhone and the iPad `scanTvCode.yaml` checks only that the camera's view opens once allowed and that the typed code is offered once refused. The Android phone emulator's camera faces a TV's QR code on its virtual scene's wall, so there `approveTvCode.yaml` reads the code, approves it and checks the TV's claim.
13. The security spec checks the page is granted the camera and refused the microphone; nothing scans a code there. `account.e2e.ts` approves a typed code only.
17. The Vega Virtual Device decodes no AC-3 and the fixture's film carries it, so Raven on Vega OS plays an episode, High Water. What it plays, where it pauses, how far a skip moves it and where it resumes are all read from the spot the server saved, never from the player's screen, which is only checked to hold no page's words and no failure. The cards on the way to the episode are pressed through Appium, not with the remote's Select.
18. Raven on Vega OS has only Home, the title pages, a search of every library with a person's page behind it, Requests with its sections' own pages, a Streams that waits for an owner (note 37), a player that plays, pauses, skips, runs on or back while Left or Right is held, offers Skip intro and moves on to what is next, a sign-in with its form and one QR code, and Settings (note 51), whose Account signs out and whose Servers and libraries only names the server in use: no Studios among the rest, where the feature is missing as well as its test. The build its tests run skips sign-in, so nothing there checks the form, the code or Settings' Account.
19. The test checks that the title's page, and Home, offer to resume from the spot; nothing presses Resume and reads where the video then starts.
20. Android TV checks what the subtitle picker says, Off, then English, then Off again; it reads no line off the picture, which ExoPlayer draws there.
21. The flow lists Requests and opens a title's page on its request button, greyed out for a title the downloader already holds. It never requests one: a request cannot be taken back and every lane shares the one fixture. Raven on Vega OS's test reads Requested on the held title's card, and finds the request button on two other titles' pages without pressing it; its mark stands on the code (note 34).
22. `downloadPlay.yaml` plays the downloaded film from its file on the device with the server still in reach. No flow cuts the network or stops the server first.
23. Apple TV checks that a library shows its Sort, and that Settings shows each of the eight sections a TV offers a viewer as the remote moves down the list, with Right going in to Playback's rows and Left coming back. It never changes the sort, and changes no setting to see it kept.
25. `downloadAway.yaml` presses Download, puts the app away with the Home key at once, holds it there twenty seconds and brings it back without a relaunch, then waits for Downloaded and finds no Retry. Nothing reads the download's progress before Home or after it, so the flow proves the film is whole after a trip away, not that it moved on while the app was away: the fixture's film is small, and on the Android phone, which fetches the original with no copy to wait on, it may be whole before Home is pressed.
26. Raven on Vega OS's title pages have the Favourite and Binging cells in their status panel, and nowhere to see what they did: it has no Favourites page, no Binge card on Home and no menu. Its test presses Favourite on the film's page, on and off, and reads the server and what the cell then says (written on 2026-12-15 and not yet run, note 27); nothing presses Binging, since the test opens no show's page.
27. The test was written on 2026-12-15, and CI cannot run it. It first ran on the Vega Virtual Device on 2026-12-28 and failed at the rating sheet, where Down from the stepper never put the remote on Save rating; the status panel, the scores and the watched and favourite marks before that step passed. That covers what Raven on Vega OS's `playback.test.ts` checks of the film's status panel, its rating sheet, its scores and its three watch states.
28. No suite reads every word. The web reads No and Yes on a film, None on a show, Binging's Off and On and the ring's number, never Some or All. Raven on the desktop reads No and Yes alone. The touch flows read the rating's label, No and Yes on a film and Off and On on a show, never None, Some or All. Android TV reads the rating's label, Binging's On and Off and a film's percentage, never No, Yes, None, Some or All. The Apple TV reads the rating's label alone. Raven on Vega OS reads what the film's rating, Watched and Favourite cells say, and opens no show; its test is unrun (note 27).
29. Only a title with all four scores is read, and only on its Requests page: Copper Season's, whose panel the web, the touch flows, Android TV and Raven on Vega OS each check for the four. No library title in the fixture has two, three or four scores, so the panel's other shapes, and the panel on a film's or a show's own page, are never seen but on Raven on Vega OS, which checks that the film's page shows each score the server gives the film, however many that is. Raven on Vega OS's tests are unrun (notes 27 and 34).
30. The words are read and the picture is not. The web and Raven on the desktop read the percentage and the time left of a film under way and Yes on a watched one, never the bar or the check, which are hidden from a screen reader and have no handle. Android TV reads the time left and the percentage, the Apple TV the time left alone, and neither the bar. Raven on Vega OS reads Yes and never the check; its test is unrun (note 27).
31. The Apple TV presses the film's heart on and off and reads its value change each time; it never opens Favourites to find the film there.
32. The web and the touch flows turn Binging on and off on the show's page and read the cell say On and Off; none looks for the show's card on Home or plays from it.
33. `editImages.yaml` (touch) and `editImages.dpad.yaml` open Kestrel Point's page on the accountless fixture and check that it offers Play and no Edit images: the half a viewer who is not the owner sees. The fixture can sign an owner in now (note 1), but neither flow asks it to, so no flow opens the Edit images screen, picks a picture or sees it on the page; only the render tests do.
34. The test was written on 2026-12-24 and has not run anywhere yet, neither on the Vega Virtual Device nor on a Fire TV, and CI cannot run it. The mark says what the test checks, never that it has passed. That covers Raven on Vega OS's Requests and Streams tests in `playback.test.ts`.
35. The web's fixture has no accounts, so its browser manages the server by turning the admin lock off; no web test signs an owner in to see the count, though the member's test does sign a member in. Its Streams finds the film under Streaming, and says nobody is streaming once the player has gone, but the test reads no device and none of the page's details. The device app's flows and the Apple TV's sign the fixture's owner in (note 1). Every suite sees the count from Home alone, of one person, and none sees a download listed on Streams.
36. The Apple TV finds the held movie and the one that is out on Requests' shelf, and reads the four scores off the card of the one that is out. It never reads that the held one is requested, and opens no title's page, so neither a request button nor the scores panel is seen there.
37. The build Raven on Vega OS's tests run skips sign-in, so nobody in them is an owner: Home's count, its Streams and Stop are never shown to them. Its test checks only that a TV with no one signed in names no Streams beside Requests, with nobody streaming at the time, which is less than a member's half. Its mark stands on the code (note 34).
38. The iPad's run of `streamsOwner.yaml` sees the count in the page's corner, opens Streams from it and finds it gone after; only a phone's run reads the number on the menu, on More. The iPad's side menu is opened once nobody is streaming, so its number is never read.
39. The web, the touch flow, Android TV and the Apple TV each read the film again right before they press Stop and give the stream ten seconds to go, well inside the thirty after which the server forgets a quiet one (`IDLE_MS`), so only Stop can have ended it. That stream is two bytes of the film the test itself read: no suite has Stop cut off a player that is really playing, or sees what that player then does.
40. `downloads.e2e.ts` opens the show library's Downloads with a season on the computer and reads the show, its season and its two episodes. It plays and deletes nothing there, and never checks that a library with no downloads lists no Downloads. The check is new on 2026-12-24; it passed on a Mac on 2026-12-31, with the rest of the suite, and has not run on Windows.
41. The web plays the film from the library's Downloads and deletes it there; the touch flow sees its Play without pressing it, and deletes it. The touch flow reads the page's sort and never changes it, so that the sort is remembered, and that season 0 is called Specials, are checked by the device app's unit and screen tests alone. A TV keeps no downloads: `librarySort.dpad.yaml` and the Apple TV's library test check that its library lists no Downloads page.
42. The web ticks Hide requested on the movies' page, sees the requested title go and a free one stay, reads the choice in the address, finds it kept by a reload and unticks it. The touch flow, Android TV and the Apple TV only read the button as Off on their way through the page and never press it, and Raven on Vega OS's test does not read it. That the device app keeps the choice, and Raven on Vega OS until it closes, is checked by unit and screen tests alone.
43. Every suite opens the movies' page alone, whose second page the fixture's twenty-seven movies reach. None opens the shows', the documentaries' or the anime's.
44. The Apple TV plays an album's track, finds the strip with the remote on it and stops the music with the strip's X. It walks past Pause without pressing it, and never opens Now Playing.
45. `studios.yaml` presses Next studio and sees the next one take the page, then leaves by a title and by All studios. It never goes Back straight after a step, nor swipes from one studio to the next.
46. The Studios tests were added on 2026-12-22 and none has run in CI yet; the device app's two flows and the Apple TV's test passed on simulators and emulators that day. The fixture has two studios with one title each. The web's accessibility check (`accessibility.axe.ts`, which a pull request runs beside the suite) scans the wall too, never a studio's own page.
47. The Apple TV's `testHoldingRightAndLeftRunsTheFilm` passed in CI on 2026-12-26, in a run started by hand on its branch. It pauses the film and holds Right, then plays it and holds Left, and reads only the time the player's line says: further on and still there once paused, then further back and moving on once playing. It never reads the speed or its climb from 2× to 6×, nor looks for the strip of frames.
48. The web's test also approves the code and sees the page sign in. `signInScan.yaml` reads the code, its words and the form on the iPhone, the iPad and the Android phone, and approves nothing: the fixture's switch leaves the code pending.
49. The people searches in `search.yaml`, `search.dpad.yaml`, the Apple TV's `RemoteFlowTests` and Raven on Vega OS's suite were added on 2026-12-28. That day they passed on simulators and emulators: the iPhone, the iPad, the Android phone, Android TV and the Apple TV. On the Vega Virtual Device the search test passed run by itself; the whole suite stops earlier, at the rating sheet's Save rating (note 27), and every test after it fails for that.
50. The phones and the iPad open all nine of a viewer's sections, pick a theme and a video quality, and find the theme kept by a relaunch. Android TV opens all eight a TV has, which is all but Downloads, and finds how long the player's controls stay up kept. The web opens Account, Playback, Servers and libraries and, in `comingSoon.e2e.ts`, Requests, finds the open section and Autoplay kept by a reload, and in a narrow window sees the list give way to one section and come back. Raven on the desktop opens Account, Playback, Subtitles, Audio, Downloads and About, and finds Autoplay and the subtitle size kept by a relaunch. The web's accessibility check (`accessibility.axe.ts`) asks for every section by its address, but the fixture's admin lock is on, so Streaming, Library and Remote access give way to Account there and Users shows only the lock. No suite opens an owner's section: the phones, the iPad, Android TV and Raven on Vega OS check only that they are not offered with no one signed in.
51. Raven on Vega OS has Settings since 2026-12-31, without Subtitles, Audio and Downloads, which it has nothing for. Its test opens Settings from Home on Playback, opens and closes the video quality's drawer without a pick, turns Autoplay off and on again and goes Back to Home. It opens no other section and never relaunches to see a choice kept, and with no one signed in it cannot reach Account, Appearance or the owner's sections. The test has not run yet, and CI cannot run it.

## The widest gaps

- **The owner's half of Settings is tested nowhere.** Streaming, Library, Remote access and Users are in Settings on every app, and no suite opens one as the owner or saves a change there. The device app's and the Apple TV's fixture can sign an owner in, and the web's browser can turn the admin lock off, as their streaming tests do; the desktop's stand-in server and Raven on Vega OS's build have no owner yet.
- **Settings' Servers and libraries is opened and never used.** No suite adds a server, switches to another or pins a library, and the Account section's picture, username and scrobbling are changed by none. The web and Raven on the desktop never open Appearance in their suites, so a theme is picked on the phones and the iPad alone.
- **Settings' rewritten tests have run on a Mac's desktop app alone.** Every other app's are still to run (see The suites). The Apple TV changes no setting, and Raven on Vega OS's test keeps none across a relaunch (notes 23 and 51).
- **Holding Left or Right is tested on the Apple TV alone, and the strip of frames nowhere.** Android TV shares the Apple TV's controls but hears a held key its own way, and Raven on Vega OS has code of its own for it; neither suite holds a key, since each only sends whole presses (Maestro's `pressKey`, and `inputd-cli button_press`). No suite asks the server for a video's frames (`GET /api/media/:id/frames`) or sees one on a TV: the strip is hidden from the screen reader and has no test id, so a test cannot yet tell it from the speed and time that stand in until the frames are ready.
- **How far a skip went is read on the web alone.** Its test reads +10, then +20 on a quick second press, then -10 the other way, and never the third step, +30. Every other suite skips ten seconds at a time and reads only where the video is.
- **Studios is walked through everywhere but Raven on the desktop, and its smaller ways only on the web.** The web, the device app and the Apple TV open a studio and step to the next. Only the web searches and sorts the wall, goes from a title to its studio and opens a library's Studios tab. The Apple TV's test does not press Play something. No suite sees the Also from row (each of the fixture's studios has one title, so there is nothing more to show), reopens the wall on the sort it was left in or steps back with Previous studio. Raven on the desktop's fixture server answers no studios and gives its titles none, so its suite needs both before it can open the wall. Raven on Vega OS has no Studios.
- **Stop on Streams is pressed on a stream, never on a player.** The web and the device app's suites press it on a stream that only Stop can have ended so soon (note 39). None has Stop cut off somebody who is really watching, so what their player does next is unseen.
- **Who is streaming is untested inside Raven on the desktop, and on Raven on Vega OS from the owner's side.** The desktop's window has the count, Streams and Stop as the web does and opens none of them; Raven on Vega OS has them too, for an owner its tests never sign in. On the web the count is seen by a browser that turned the admin lock off, never by a signed-in owner.
- **Hide requested is pressed on the web alone.** The device app and Raven on Vega OS have the same button and no suite presses it. The fixture's held title, Harbour Lights, cannot stand in for a requested one: it wears the Requested check, but it is not on the server's list of requests, which is what the button hides by. The web's test requests a title first; a device flow cannot, since the lanes share the fixture and a request is never taken back.
- **Requests is untested inside Raven on the desktop,** its sections' pages, scores and Hide requested included: the desktop suite's stand-in server answers none of what the page asks for. On every app only the movies' own page is opened, never the shows'.
- **Raven on Vega OS's newest tests have not passed, and one of the desktop's has not run on Windows.** All that Raven on Vega OS checks of Requests, Streams and Settings (notes 34 and 51) stands on the code alone, and its status panel's test stops part way (note 27). A library's Downloads inside Raven on the desktop has passed on a Mac alone (note 40). The other apps' passes with the same features are local ones, still to be repeated by CI.
- **What the 2026-12-19 and 2026-12-20 changes added has no test.** Card sizes, the Versions rows' own progress, a show staying in the library it was opened from and the pinned libraries' keys 1 to 4 are asserted by unit tests only. The fixture holds one library of each kind and one file a title, so the last two cannot be seen end to end until it holds a second Series library (a 4K copy of Lantern Bay) and a film with two files.
- **Playback warm-up is tested end to end nowhere.** Every Raven readies the video a title's Play opens, and every player with an up next readies the next one from the credits, through the server's `?prepare=` and `?prepared=` masters; no suite checks that a page made a prepared session, that Play claimed it rather than minting one, or that the credits readied the next episode. A break would only slow the start, so nothing else would catch it.
- **Edit images is checked from the viewer's side only.** The device app's flows see that a non-owner is offered no Edit images; no suite opens the screen as the owner and sees a new picture land, on the web, Raven on the desktop or any device, and the Apple TV checks neither half. The fixture can sign an owner in now, as the streaming flows have it do, so the owner's half is within reach.
- **Raven on Vega OS is a handful of screens, and CI runs none of its tests.** No suite opens its sign-in, its QR code or its Settings' Account, whose rules alone have unit tests, and it has no library page and no search of its libraries. Of its Settings only Playback is opened, by a test not yet run (note 51). Its player has no subtitles, audio pick or Next button; its Skip intro, its up next card and what Autoplay does at the end have no test. What it has is tested on a Mac with the Vega SDK alone, and its playback only through the server's saved spot. Requests, its movies' own page and its title page's panels have tests that are not yet run, and Streams is never shown there, since its tests sign no owner in.
- **The status panel is read in part.** The web, the touch flows, Android TV and the Apple TV rate a title and take the rating back, and Raven on Vega OS has an unrun test that does (note 27); Raven on the desktop rates nothing and never opens a show's panel. Binging is pressed on the web, the touch flows and Android TV alone. Some and All are read nowhere, and no app changes a rating it has already given.
- **A title's three states are read by their words, the picture mostly not.** Under way, every app reads the time left and all but the Apple TV the percentage; watched, the web, the desktop, the touch flows and Raven on Vega OS read Yes and neither TV does. The bar and the check on the picture are seen by the touch flows and, for the bar, Raven on Vega OS alone. An episode's page is checked in none of the three states.
- **The scores panel is seen full or not at all.** One Requests title has all four scores, and the web, the touch flows, Android TV and Raven on Vega OS read them; no title has two or three, no library title has four, and Raven on the desktop and the Apple TV read no panel.
- **Signing a TV in by its QR code is tested on each side, never across.** Both TVs show a code and sign in once the stand-in approves it; the web, Raven on the desktop and the phones approve a code the stand-in made up. No run has a real TV's code approved by a real phone or page, and only the Android phone reads a QR code with a camera.
- **Only Raven on the desktop and the touch flows' `staysSignedIn.yaml` stay signed in.** The web and both TVs sign in, and none relaunches to see the account still there. Sign-up, password reset and the pending page are tested nowhere, and neither TV types an email and a password.
- **Apple TV's player is thinly tested in CI.** Pausing and holding Left or Right have a test there (note 47); the ten second skips, starting over and resuming need a real Apple TV; subtitles, audio and next have no test at all, though Android TV, which shares the chrome, has them.
- **Resuming is only offered, not done, on the web and Android TV.** Both check the Resume button and its spot. Only Raven on the desktop and the touch flows press it and read where the video starts.
- **Previous, skip intro, autoplay at the end, quality and a remembered track pick are tested on the web and desktop only.** Every device app has all five, and Raven on Vega OS has Skip intro and Autoplay.
- **A phone's downloads are thin.** One film downloads, plays with the server up, comes back whole from a trip away from the app, is still there after a relaunch, and is deleted. A season, an album, a pause, a position saved offline and playing with no network are untested on the iPhone, the iPad and the Android phone, and the trip away never shows the download moving while the app is put away.
- **A locked library's PIN is tested nowhere,** since every fixture is accountless or has no PIN.
- **Music stops at one track.** Every app with music plays one track, and all but the Apple TV pause it (note 44). No suite presses Next, lets the queue roll on, makes a playlist or downloads an album; Wren's suites do, in [its own table](../../wren/docs/e2e-coverage.md). The mini-player's X, which stops the music, is pressed on the web, the phones, the iPad and both TVs, and never inside Raven on the desktop's window, which draws the same X.
- **Raven on the desktop skips a few pages the web tests.** Studios, Libraries, a library's In progress, a library's own search box, Requests, Streams, the hero and Binge are never driven inside its window.
- **Binge's card on Home is Android TV only.** The web and the touch flows now turn Binging on and off on the show's page, and none finds the card or plays from it; Raven on the desktop, the Apple TV and Raven on Vega OS press nothing.
