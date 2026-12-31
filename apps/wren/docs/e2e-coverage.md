# Wren's end to end coverage, app by app

Which features each Wren app's end to end suite exercises, so the gaps show at a glance. A row is a feature of Wren's; a column is one of the apps Wren ships as. Raven's video apps have a table of their own, [Raven's end to end coverage](../../raven/docs/e2e-coverage.md). It lists what the suites run, not what unit tests cover.

Read on 2026-12-24 from the suites themselves. A new end to end test, or a new Wren app, changes this table: update it in the same change.

| Mark | Meaning |
| :-: | --- |
| ✅ | The app's suite tests it |
| ⚠️ n | Tested with a caveat: note n under the table |
| ❌ | The app has the feature, or should, and no end to end test covers it |
| ➖ | Does not apply to that app |

## The suites

Every suite opens on `@raven/server`'s `serve:fixture`, whose open music library holds one album, Morning Chorus by The Fixture Birds, three twenty second tracks (First Light, Dawn Song, Open Sky). Accounts are off there, so every app opens with no sign-in. No flow carries a tag and no test is skipped, so each lane runs every test in its folder; the iPhone, iPad and Android phone differ only where a flow branches on what is on screen or on `when: platform:`.

The phone and tablet flows last ran on 2026-12-24, from the working tree of the branch that changed `downloadAlbum.yaml`, on hidden simulators and an emulator on a Mac. Those are local passes, not CI's. The seven flows there were then all passed on the iPhone, the iPad and the Android phone, there `scanTvCode.yaml` only on a rerun with an older Wren on the emulator switched off. The web, the Mac and both TVs were not part of that run.

**These suites are off in CI for now**: their jobs run only while the repository variable `WREN_E2E` is `on` ([how](../../../docs/ci-jobs.md#wrens-end-to-end-suites)). Each still runs locally by its `bun` command.

| App | Suite | Driven by | Its job in CI |
| --- | --- | --- | --- |
| Web | `apps/wren/wren-web/e2e`, every `*.e2e.ts` | Playwright in Google Chrome, wide and at phone width | 🎵 E2E Wren web |
| iPhone | `apps/wren/wren-app/e2e`, all nine flows | Maestro on an iPhone simulator | 🎵 E2E Wren iPhone |
| iPad | The iPhone's nine flows (`e2e:ipad` runs `e2e`) | Maestro on an iPad simulator, by the tablet's sidebar and player bar | 🎵 E2E Wren iPad |
| Android phone | The iPhone's nine flows | Maestro on an Android phone emulator, whose camera faces a TV's QR code on its virtual scene | 🎵 E2E Wren Android |
| Mac | `apps/wren/wren-desktop/e2e` | Playwright driving Electron: the window, the menu, the loopback host's security and the window's state, and one walk from Home to a playing track | 🎵 E2E Wren Mac desktop |
| Apple TV | `apps/wren/wren-tv/tvos-e2e`, one test | An XCUITest the Siri Remote drives, on an Apple TV simulator | 🎵 E2E Wren Apple TV |
| Android TV | `apps/wren/wren-tv/e2e`, all four flows | Maestro on the Android TV emulator, by the remote's keys alone | 🎵 E2E Wren Android TV |

## Coverage

| Feature | Web | iPhone | iPad | Android phone | Mac | Apple TV | Android TV |
| --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **Signing in** | | | | | | | |
| Sign in with an account | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Stay signed in across a reload or relaunch | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Sign out | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Open straight onto the server with no account | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| A TV shows its sign-in code and QR code, and signs in once a phone approves | ➖ | ➖ | ➖ | ➖ | ➖ | ❌ | ❌ |
| Approve a TV's sign-in: the camera reads its QR code, or the code is typed without it | ❌ | ⚠️ 14 | ⚠️ 14 | ⚠️ 14 | ⚠️ 15 | ➖ | ➖ |
| **Home** | | | | | | | |
| Home lists the album under Recently added | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Home's tile opens the album | ✅ | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| Sort Home's albums by Date added or Latest released | ⚠️ 1 | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| Shuffle all | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 16 | ⚠️ 16 |
| Continue listening resumes the queue | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Library** | | | | | | | |
| Library lists its categories with what each holds | ✅ | ⚠️ 2 | ➖ | ⚠️ 2 | ❌ | ⚠️ 2 | ⚠️ 2 |
| Albums opens the album's page | ✅ | ✅ | ✅ | ✅ | ❌ | ⚠️ 8 | ⚠️ 8 |
| An album's page lists its tracks in order under its artist | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Artists opens the artist, whose page leads to the album | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Genres opens the albums of the genre pressed | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Holding the A to Z rail and sliding along it | ❌ | ❌ | ❌ | ❌ | ❌ | ➖ | ➖ |
| Songs lists every song, and its search box narrows them | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| A list's sort and cover size | ❌ | ⚠️ 25 | ⚠️ 25 | ⚠️ 25 | ❌ | ❌ | ❌ |
| An artist's albums, the latest released first, and their sort | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| An album's tile shows the date its list is in order of | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Unmatched albums, In progress and Recently finished | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Back from an album to Albums, and from Albums to Library | ❌ | ✅ | ⚠️ 17 | ✅ | ❌ | ❌ | ⚠️ 8 |
| **Holding a cover** | | | | | | | |
| An album tile's cover opens what the album is, and its Go to artist and Go to album | ✅ | ✅ | ✅ | ✅ | ❌ | ➖ | ➖ |
| An album downloads from its held cover, and is removed there | ➖ | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
| A short tap on the cover still opens the album | ✅ | ⚠️ 6 | ⚠️ 6 | ⚠️ 6 | ➖ | ➖ | ➖ |
| The playing song's cover opens what the song is | ⚠️ 12 | ⚠️ 13 | ⚠️ 13 | ⚠️ 13 | ❌ | ➖ | ➖ |
| A song row's art opens the song's menu, the screen reader's long press too | ❌ | ❌ | ❌ | ❌ | ❌ | ➖ | ➖ |
| **Favourites and playlists** | | | | | | | |
| Like a song, find it under Favourites, and take it off | ⚠️ 3 | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Like an album, find it under Favourites, and take it off | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Follow an artist | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Make a playlist and add a song to it from the song's menu | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Search** | | | | | | | |
| Find a song and play it | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Find the album under the Albums filter and open it | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ 9 |
| A search that finds nothing says so, and Clear search goes back to Browse | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Recent searches | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Playing** | | | | | | | |
| Play the album from its page | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| The track is heard: the audio's position moves on | ✅ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| Play from the track pressed, the rest of the album after it | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Next moves to the following track | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ |
| Previous goes back a track | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Pause | ✅ | ⚠️ 10 | ⚠️ 10 | ⚠️ 10 | ⚠️ 10 | ⚠️ 10 | ⚠️ 10 |
| Mute and unmute | ✅ | ➖ | ➖ | ➖ | ❌ | ➖ | ➖ |
| Scrub, shuffle and repeat | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| The bar opens Now Playing, and Close or Escape puts it away | ✅ | ⚠️ 18 | ⚠️ 18 | ⚠️ 18 | ⚠️ 18 | ❌ | ❌ |
| The bar's or mini player's X, or a TV sidebar's Stop, stops the music and takes the player away | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ |
| Now Playing says where it plays: this browser, this Mac, this iPhone | ✅ | ❌ | ❌ | ❌ | ✅ | ➖ | ➖ |
| Up next: remove a song, and Clear empties it | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Up next: move a song up or down | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Lyrics | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| A song's menu: Play next and Add to queue | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| The equalizer marks the playing song's playlist row and the player bar | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `/design` shows the equalizer at its three sizes | ✅ | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| **Settings** | | | | | | | |
| Pick a theme, and it is still worn after a reload or relaunch | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Match device: one theme while the device is light, another while it is dark | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Name the server, and the status says the name | ⚠️ 19 | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Pick the music library Home, Search and the collection show | ⚠️ 4 | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Settings shows the address Wren plays from | ✅ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| Pick how the account's dates are written | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Downloads and offline** | | | | | | | |
| Download an album and find it under Downloads, whose entry says how many albums it holds (note 24) | ➖ | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
| Downloads says its files are the originals where the device plays them, with no quality to pick | ➖ | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
| An album carries on downloading while Wren is put away, and is whole once it is brought back | ➖ | ⚠️ 22 | ⚠️ 22 | ⚠️ 22 | ➖ | ➖ | ➖ |
| A download is still there after Wren is closed and opened again | ➖ | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
| Remove a download, or all of them | ➖ | ❌ | ❌ | ❌ | ➖ | ➖ | ➖ |
| Play a download with no server or network | ➖ | ❌ | ❌ | ❌ | ➖ | ➖ | ➖ |
| A storage limit holds a download back | ➖ | ❌ | ❌ | ❌ | ➖ | ➖ | ➖ |
| **Layout** | | | | | | | |
| The tab bar opens each of the four tabs | ✅ | ⚠️ 5 | ➖ | ⚠️ 5 | ❌ | ➖ | ➖ |
| The mini player's Next, and the mini player opening Now Playing | ✅ | ✅ | ➖ | ✅ | ❌ | ➖ | ➖ |
| The sidebar opens each place | ✅ | ➖ | ⚠️ 20 | ➖ | ⚠️ 11 | ⚠️ 11 | ⚠️ 11 |
| B folds the sidebar to its icons, kept across a reload | ✅ | ➖ | ➖ | ➖ | ❌ | ➖ | ➖ |
| An address that leads nowhere goes Home | ⚠️ 7 | ➖ | ➖ | ➖ | ➖ | ➖ | ➖ |
| A sheet opens with the device held sideways, and stays up as it turns | ➖ | ✅ | ✅ | ✅ | ➖ | ➖ | ➖ |
| **The Mac's window and menu bar** | | | | | | | |
| One window opens on Home, served from the loopback web host, whose `/api` reaches the server | ➖ | ➖ | ➖ | ➖ | ✅ | ➖ | ➖ |
| The menu bar holds Wren's menus, Show Wren under Window and the web site under Help | ➖ | ➖ | ➖ | ➖ | ✅ | ➖ | ➖ |
| Closing the window hides it, and Show Wren brings it back | ➖ | ➖ | ➖ | ➖ | ✅ | ➖ | ➖ |
| Music keeps playing while the window is hidden | ➖ | ➖ | ➖ | ➖ | ⚠️ 21 | ➖ | ➖ |
| Help opens Wren on the web in the browser | ➖ | ➖ | ➖ | ➖ | ✅ | ➖ | ➖ |
| Security baseline: no Node in the page, the Host check, the CSP, the camera and no other permission | ➖ | ➖ | ➖ | ➖ | ✅ | ➖ | ➖ |
| A link to anywhere else opens in the browser, and the page stays | ➖ | ➖ | ➖ | ➖ | ✅ | ➖ | ➖ |
| The window opens where it was left | ➖ | ➖ | ➖ | ➖ | ✅ | ➖ | ➖ |
| **On the TV's home screen** | | | | | | | |
| The Apple TV's Top Shelf shows the latest releases, or the invitation to sign in | ➖ | ➖ | ➖ | ➖ | ➖ | ❌ | ➖ |
| **In the car** | | | | | | | |
| CarPlay | ➖ | ❌ | ➖ | ➖ | ➖ | ➖ | ➖ |
| Android Auto | ➖ | ➖ | ➖ | ❌ | ➖ | ➖ | ➖ |

## Notes

1. The web suite checks that Home opens sorted by Date added; it never picks Latest released.
2. The iPhone and Android phone flows open Albums by its label, which says what it holds ("Albums, 1"), and both TV suites wait for the focus on a category that starts with Albums; none asserts a category's count. The one count read in Library is Downloads', which stands above the categories (note 24). A tablet has no Library page: its sidebar lists the categories.
3. The web suite likes the song with the heart at its row's end, which only the web has; the apps like a song from its menu, which no suite presses.
4. The web suite checks only that the fixture's one music library is picked: with one library there is nothing else to pick.
5. The iPhone and Android phone flows press only the Library tab.
6. The flows open the album from Albums with a tap on its tile, wherever on the tile the tap lands; none aims a short tap at the cover and checks that no menu opened.
7. Wren on the web has no page for an address that leads nowhere: it opens Home, and the suite checks that it does. The apps have no addresses to type.
8. Both TV suites open Albums from Library and find the album listed; neither opens the album from there. The Android TV flow then goes Back from Albums to Library, and the Apple TV test stops at Albums.
9. The Android TV flow searches for a word of the album's title, picks the Albums filter and finds the album shown; it never opens it.
10. Pause is pressed and nothing is asserted of it: the phone and tablet flows tap Pause and then read only the track's name, and both TV suites press the remote's play and pause key last. Wren for Mac checks that the bar shows Pause while the track plays, and never presses it.
11. The Apple TV test opens Library from the sidebar; the Android TV flows open Library and Search; Wren for Mac opens Settings and Home. None opens the rest.
12. The web suite holds the mini player's cover at phone width and follows its Go to artist; it never holds Now Playing's cover or the player bar's, and never opens a cover's menu with a right click.
13. The flow opens Now Playing by whichever song is playing (the fixture's songs last twenty seconds, so a slow emulator may be on the second), holds its cover, reads the song's album off its menu and sees Go to album; it presses nothing on that menu, and never holds the mini player's cover or the tablet player bar's.
14. The build is accountless, so Settings shows no Sign in a TV: `scanTvCode.yaml` opens `/link` by `wren://link`, and no code is ever approved. A simulator has no camera, so on the iPhone and iPad it checks the camera opens once allowed and the typed code is offered once refused, and types nothing. Only the Android phone emulator reads a QR code, from its virtual scene's wall, and it stops at Looking for your TV.
15. Wren for Mac's security spec checks the page is granted the camera and refused the microphone and notifications; nothing opens `/link` or scans a code there.
16. Both TV suites wait for the focus on Shuffle all as Home opens; neither presses it.
17. On the iPad the flow goes Back from the album to Albums, then opens Downloads from the sidebar: a tablet has no Library page to go back to.
18. The bar is pressed and Now Playing opens, and nothing puts it away: the phone and tablet flows go on to hold its cover, and Wren for Mac reads the track's name and where it plays.
19. The name is the account's, and the fixture has no accounts: the web suite types a name and checks it is refused, with the status still saying Raven. A name that is kept is never tested.
20. The iPad flows open Albums and Downloads from the sidebar; none opens Home, Search, Settings or another category from it.
21. Wren for Mac checks only that the page lives on behind the hidden window. No track is playing then, so nothing checks the music goes on.
22. `downloadAway.yaml` presses Download, puts Wren away with the Home key at once, holds it there twenty seconds and brings it back without a relaunch, then waits for Downloading to go and finds Downloaded and no Retry download. Nothing reads how many tracks were down before Home or after it, and the fixture's three twenty second tracks may all be whole before Home is pressed, so the flow proves the album is whole after a trip away, not that it moved on while Wren was away.
24. `downloadAlbum.yaml` reads "Downloads, 1 album" off Library's first card on the iPhone and the Android phone, and off the sidebar on the iPad, before it opens Downloads and again after a relaunch. It never reads the size beside the count, nor what the entry says while nothing is downloaded.
25. `turned.yaml` picks Album Artist in Albums and reads it back off the Sort button. The fixture has one album, so nothing checks the order, and no flow picks a cover size.

## The widest gaps

- **Wren signs in nowhere.** Every suite opens on the accountless fixture, so the sign-in page, a refused account, staying signed in and sign out are never driven, on any of the seven apps.
- **Signing a TV in by its QR code is tested end to end nowhere.** Neither TV suite shows a code, since both open accountless. The web's `/link` is never opened. The phones and the tablet open the camera, only the Android phone reads a code, and no account then approves it. Wren for Mac checks the camera's permission and scans nothing.
- **The phones and the tablet are tested far less than the web.** Their nine flows open Home, list a genre's albums, play, step, download one album (once with a trip away from the app), hold two covers, search and turn the device with a sheet open; favourites, playlists, Up next, lyrics and Settings are driven on the web alone, though every app has them.
- **The TVs play one album and stop.** Now Playing, Up next, lyrics, favourites, playlists and Settings are never opened by the remote; the Apple TV's one test never presses Next, never searches and never reaches the sidebar's Stop, which the Android TV flow presses.
- **Wren for Mac is the web's pages, and its suite drives almost none of them.** It opens the album from Home, plays it and opens Now Playing; search, Library, favourites, playlists, Up next, the theme and the bar's X, which stops the music, are never driven inside its window.
- **Pause is asserted on the web alone.** Every other suite presses it, or sees its button, and checks nothing after.
- **Downloads stop at one album,** on the iPhone, iPad and Android phone: downloaded, listed as original files, and whole after a trip away from the app, which never shows it moving while away, and still there after a relaunch. Removing one, the storage limit, a playlist and playing offline are untested.
- **Nothing presses a song's menu's Play next or Add to queue, the lyrics, scrubbing, shuffle, repeat or Shuffle all** in any Wren app, and Continue listening, recent searches, the order a list's sort gives and Match device are tested nowhere.
- **CarPlay, Android Auto and the Apple TV's Top Shelf have no test.**
