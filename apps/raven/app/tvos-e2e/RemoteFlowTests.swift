import XCTest

/// raven on the Apple TV, driven only by the Siri Remote, against
/// `@raven/server`'s `serve:fixture` on the loopback. It drives the build installed on the
/// simulator (Release, development variant), so it names the app by its bundle id.
final class RemoteFlowTests: RemoteTestCase {
  private enum Fixture {
    static let film = "Kestrel Point"
    static let show = "Lantern Bay"
    static let season = "Season 1"
    /// The first episode's row in its season, which goes on to say how long it runs.
    static let episodeRow = "E1 · Low Tide"
    static let album = "Morning Chorus"
    /// The album's first track, as its row says it: its number, then its name.
    static let firstTrack = "1. First Light"
    /// The libraries, in the server's order, which is the order Libraries stacks them in.
    static let films = "Films"
    static let music = "Music"
    static let series = "Series"
    /// The studios behind the show and the film, whose tiles go on to say what each holds. Each
    /// has one title, so they stand by name.
    static let showStudio = "Network One"
    static let filmStudio = "Warner Bros."
    /// Requests' first movie, which the fixture's Radarr holds, so its card goes on to say so.
    static let firstUpcoming = "Harbour Lights"
    /// The movies past the twenty that the movies' own page reads first. A card goes on after its
    /// title to say its day, so each is matched with the comma that follows it.
    static let secondPage = (18...24).map { "Slow River \($0)," }
    /// A movie on Requests that is out, and its scores as its card says them, in the strip's order.
    static let scoredUpcoming = "Copper Season"
    static let upcomingScores =
      "Metacritic 81 out of 100, Letterboxd 4.1 out of 5, IMDb 7.8 out of 10, TMDB 7.6 out of 10"
  }

  /// The test ids the item page gives what has no words of its own to be found by.
  private enum Ids {
    static let timeLeft = "item-time-left"
  }

  private enum Copy {
    static let play = "Play"
    /// The player's line, whose value says where the video is: "0:12 of 1:00".
    static let seek = "Position"
    /// The music strip's main plate, and the X at its end.
    static let openNowPlaying = "Open Now Playing"
    static let closePlayer = "Stop the music and close the player"
    /// The hero's Play says the title it plays: "Play Kestrel Point".
    static let heroPlay = "Play "
    /// A show's and a season's Play says the episode it plays next: "Play S01E01".
    static let playEpisode = "Play S"
    static let continueWatching = "Continue watching"
    static let resume = "Resume from"
    static let markWatched = "Mark watched"
    static let watched = "Watched"
    /// The status panel's first cell says the mark after this: "Your rating: No rating".
    static let yourRating = "Your rating"
    static let noRating = "Your rating: No rating"
    static let outOf100 = " out of 100"
    static let saveRating = "Save rating"
    static let removeRating = "Remove rating"
    static let favourite = "Favourite"
    static let seasons = "Seasons"
    static let episodes = "Episodes"
    /// An episode's ways up, to its season and its show.
    static let goToSeason = "Go to Season 1"
    static let goToShow = "Go to Lantern Bay"
    /// The side menu's rows, top to bottom, with no library pinned.
    static let search = "Search"
    static let searchField = "Search every library"
    static let seeAllInSeries = "See all in Series"
    static let seeAllInFilms = "See all in Films"
    static let seeAllDirected = "See all: Directed by Lana Wachowski"
    static let nothingMatches = "Nothing in any library matches \"nowhere\"."
    static let requests = "Requests"
    /// The heading over Requests' movies, a link to their own page.
    static let seeAllMovies = "See all: New and upcoming movies"
    static let hideRequested = "Hide requested: Off"
    static let libraries = "Libraries"
    static let studios = "Studios"
    static let playSomething = "Play something"
    static let nextStudio = "Next studio, "
    static let previousStudio = "Previous studio, "
    static let settings = "Settings"
    static let menuRows: Set<String> = [
      search, studios, continueWatching, "Binge", requests, "Favourites", libraries, settings,
      "Keep menu open", "Fold menu away",
    ]
    /// The side menu's theme row says the theme worn: "Theme: Patina".
    static let themeRow = "Theme: "
    /// Libraries' summary counts the videos too: "3 libraries · 4 videos".
    static let librariesSummary = "3 libraries · "
    /// A library's Sort says the sort chosen: "Sort: Release date".
    static let sort = "Sort: "
    /// A library's other pages, a button apiece, named for where each goes.
    static let showFavourites = "Show Favourites"
    static let showDownloads = "Show Downloads"
    /// Settings' sections, in their order, and a word each one's settings show.
    static let accountSection = "Account"
    static let signOut = "Sign out"
    static let appearanceSection = "Appearance"
    static let playbackSection = "Playback"
    static let videoQuality = "Video quality: "
    static let subtitlesSection = "Subtitles"
    static let subtitleSize = "Size: "
    static let audioSection = "Audio"
    static let coverEqualizer = "Cover equalizer: "
    static let serversSection = "Servers and libraries"
    static let signInToAdd = "Sign in to keep more servers on your account."
    static let requestsSection = "Requests"
    static let yourRequests = "Your requests"
    static let aboutSection = "About"
    static let version = "Version: "
  }

  override func setUp() {
    continueAfterFailure = false
  }

  /// Moves from the hero's Play, which Home opens on, down to the film, plays it, leaves with
  /// Menu, finds it under Continue watching with the focus back on the card it was opened from,
  /// then leaves the app with Menu on Home.
  func testPlaysFromHomeAndMenuComesBack() throws {
    /*
     * The play below saves a spot. Home is opened afresh and the spot cleared however the test
     * ends, a failed assertion included, so the tests and flows after it find the film never
     * started.
     */
    addTeardownBlock {
      self.launchHome()
      self.clearAnySavedSpot()
    }
    launchHome()
    moveDownToTheFilm()
    XCTAssertFalse(app.staticTexts[Copy.continueWatching].exists, "Nothing is being watched yet")

    press(.select)
    XCTAssertTrue(waitForFocus(timeout: 30) { $0 == Copy.play }, "The film's page opens on Play")

    /*
     * The film is an MKV, which plays through the server's HLS remux under the system's
     * transport. Twenty seconds in, more than one ten-second save has landed.
     */
    press(.select)
    sleep(20)
    attachScreenshot(named: "playing")

    // Menu leaves the player for the page, which offers to resume where it stopped.
    press(.menu)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0.hasPrefix(Copy.resume) },
      "Menu leaves the player for the film's page, with the spot saved"
    )

    /*
     * Menu again goes back to Home, now with the film under Continue watching, and the focus
     * on the card the page was opened from, not on the new first card.
     */
    press(.menu)
    XCTAssertTrue(app.staticTexts[Copy.continueWatching].waitForExistence(timeout: 30))
    let cards = app.buttons.matching(NSPredicate(format: "label == %@", Fixture.film))
      .allElementsBoundByIndex
    XCTAssertTrue(
      waitForFocus(timeout: 10) { $0 == Fixture.film },
      "Back on Home the focus is on the film's card; the cards are at \(cards.map(\.frame))"
    )
    XCTAssertEqual(cards.count, 2, "The film sits under Continue watching and on its own shelf")
    let continuing = cards.min { $0.frame.minY < $1.frame.minY }
    let focused = focusedElement()
    XCTAssertNotNil(continuing)
    XCTAssertGreaterThan(
      focused.frame.minY,
      continuing?.frame.minY ?? .infinity,
      "Focus is back on the card the film was opened from, below Continue watching"
    )
    attachScreenshot(named: "back-on-home")

    // On Home, Menu is tvOS's: the app goes to the background.
    press(.menu)
    XCTAssertTrue(app.wait(for: .runningBackground, timeout: 15), "Menu on Home leaves the app")
  }

  /// Holds Right on the paused film, which runs on and stays paused where the key came up, then
  /// plays it and holds Left, after which it plays on by itself.
  func testHoldingRightAndLeftRunsTheFilm() throws {
    addTeardownBlock {
      self.launchHome()
      self.clearAnySavedSpot()
    }
    launchHome()
    moveDownToTheFilm()
    press(.select)
    XCTAssertTrue(waitForFocus(timeout: 30) { $0 == Copy.play }, "The film's page opens on Play")
    press(.select)
    sleep(6)

    press(.playPause)
    XCTAssertTrue(waitForFocus(timeout: 10) { $0 == Copy.play }, "Paused, the remote is on Play")
    let paused = try XCTUnwrap(playedSeconds())

    remote.press(.right, forDuration: 2)
    // Read before the controls go, three seconds after the key comes up.
    sleep(1)
    let ahead = try XCTUnwrap(playedSeconds())
    XCTAssertGreaterThan(ahead, paused + 15, "Two seconds held go further than a skip")
    XCTAssertLessThan(ahead, 60, "The film has not run out")
    // Left alone the controls go, paused or not, and Up brings them back on Play.
    sleep(6)
    press(.up)
    XCTAssertTrue(waitForFocus(timeout: 10) { $0 == Copy.play }, "Still paused, the remote is on Play")
    XCTAssertEqual(playedSeconds(), ahead, "Paused before the hold, it stays paused after it")
    attachScreenshot(named: "held-right-paused")
    XCTAssertTrue(
      waitForFocus(pressing: .up, tries: 2) { $0 == Copy.seek }, "Up from Play reaches the line")

    // On the line, Select plays.
    press(.select)
    remote.press(.left, forDuration: 1.5)
    sleep(1)
    let back = try XCTUnwrap(playedSeconds())
    XCTAssertLessThan(back, ahead, "Left held runs the film back")
    sleep(3)
    // Left alone the controls have gone, and Up brings them back.
    press(.up)
    XCTAssertGreaterThan(
      try XCTUnwrap(playedSeconds()), back, "Playing before the hold, it plays on after it")
  }

  /// A show's card on Home leads to its page, its season, an episode's row and the episode's
  /// page, and Menu walks the same way back, the focus on what opened each page.
  func testShowLeadsToItsSeasonAndEpisode() throws {
    launchHome()

    /*
     * With no library pinned Home shelves every library, in the server's order, so the series
     * are the last: Down goes from the hero through each shelf's See all and card to the show.
     */
    XCTAssertTrue(
      waitForFocus(pressing: .down, tries: 10) { $0 == Fixture.show },
      "Down goes to the show's card"
    )
    press(.select)
    XCTAssertTrue(waitForEpisodesPage(), "The show's page opens on the episode it plays next")
    XCTAssertTrue(shows(Copy.seasons), "The show lists its seasons")

    XCTAssertTrue(
      waitForFocus(pressing: .down, tries: 3) { $0 == Fixture.season },
      "Down from the actions lands on the first season"
    )
    press(.select)
    XCTAssertTrue(waitForEpisodesPage(), "The season's page opens on the episode it plays next")
    XCTAssertTrue(shows(Copy.episodes), "The season lists its episodes")

    XCTAssertTrue(
      waitForFocus(pressing: .down, tries: 3) { $0.hasPrefix(Fixture.episodeRow) },
      "Down from the actions lands on the first episode"
    )
    press(.select)
    XCTAssertTrue(waitForTitlePage(), "The episode's page opens on Play")
    XCTAssertTrue(shows(Copy.goToSeason), "The episode links up to its season")
    XCTAssertTrue(shows(Copy.goToShow), "The episode links up to its show")
    attachScreenshot(named: "episode")

    press(.menu)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0.hasPrefix(Fixture.episodeRow) },
      "Menu goes back to the season, on the episode's row"
    )
    press(.menu)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0 == Fixture.season },
      "Menu goes back to the show, on the season's card"
    )
    press(.menu)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0 == Fixture.show },
      "Menu goes back to Home, on the show's card"
    )
  }

  /// A track pressed on its album's page plays the album from it: the strip comes up across the
  /// top and takes the remote. Right along it, past Play or Pause and Next, is its X, which stops
  /// the music and takes the strip away.
  func testPlaysATrackAndTheStripsXStopsTheMusic() throws {
    launchHome()
    moveToMenuRow(Copy.libraries)
    press(.select)
    XCTAssertTrue(
      waitForFocus(pressing: .down, tries: 3) { $0 == Fixture.music },
      "Down goes to the music library"
    )
    press(.select)
    XCTAssertTrue(shows(Fixture.album), "The music library opens on its albums")
    XCTAssertTrue(
      waitForFocus(pressing: .right, tries: 6) { $0.hasPrefix(Fixture.album) },
      "Right reaches the album's card"
    )
    press(.select)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0 == Copy.play },
      "The album's page opens on Play"
    )
    XCTAssertTrue(
      waitForFocus(pressing: .down, tries: 3) { $0.hasPrefix(Fixture.firstTrack) },
      "Down goes to the album's first track"
    )

    press(.select)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0 == Copy.openNowPlaying },
      "The strip comes up with the remote on it"
    )
    attachScreenshot(named: "strip")
    XCTAssertTrue(
      waitForFocus(pressing: .right, tries: 4) { $0 == Copy.closePlayer },
      "Right along the strip reaches its X"
    )
    press(.select)
    XCTAssertTrue(
      element(matching: "label == %@", Copy.openNowPlaying).waitForNonExistence(timeout: 10),
      "The X stops the music and takes the strip away"
    )
    attachScreenshot(named: "stopped")
  }

  /// Libraries, in the side menu, lists every library on the server, and each opens on its
  /// grid: the shows, the albums and the films, with Menu back on the library's own card.
  func testLibrariesListsEveryLibraryAndEachOpensOnItsGrid() throws {
    launchHome()
    moveToMenuRow(Copy.libraries)
    press(.select)

    // The cards stack in the server's order, the focus on the first.
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0 == Fixture.films },
      "Libraries opens on its first library"
    )
    XCTAssertTrue(shows(startingWith: Copy.librariesSummary), "The summary counts three libraries")
    XCTAssertTrue(
      waitForFocus(pressing: .down, tries: 3) { $0 == Fixture.music },
      "Down goes to the music library"
    )
    XCTAssertTrue(
      waitForFocus(pressing: .down, tries: 3) { $0 == Fixture.series },
      "Down goes to the show library"
    )
    attachScreenshot(named: "libraries")

    press(.select)
    XCTAssertTrue(shows(startingWith: Fixture.show), "The show library opens on its shows")
    XCTAssertTrue(shows(startingWith: Copy.sort), "A library's grid has its Sort")
    press(.menu)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0 == Fixture.series },
      "Menu goes back to Libraries, on the show library's card"
    )

    XCTAssertTrue(waitForFocus(pressing: .up, tries: 3) { $0 == Fixture.music })
    press(.select)
    XCTAssertTrue(shows(Fixture.album), "The music library opens on its albums")
    press(.menu)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0 == Fixture.music },
      "Menu goes back to Libraries, on the music library's card"
    )

    XCTAssertTrue(waitForFocus(pressing: .up, tries: 3) { $0 == Fixture.films })
    press(.select)
    XCTAssertTrue(shows(startingWith: Fixture.film), "The movie library opens on its films")
    XCTAssertTrue(shows(startingWith: Copy.sort), "A library's grid has its Sort")
    XCTAssertTrue(shows(Copy.showFavourites), "A library lists its other pages")
    XCTAssertFalse(
      element(matching: "label == %@", Copy.showDownloads).exists,
      "A TV keeps no downloads, so its library has no Downloads page"
    )
    attachScreenshot(named: "films")
    press(.menu)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0 == Fixture.films },
      "Menu goes back to Libraries, on the movie library's card"
    )
  }

  /// Studios, in the side menu, opens on its first tile and a studio on Play something. The next
  /// studio takes that one's place, so one Menu goes back to the wall, on the tile opened.
  func testStudiosOpensOneStepsToTheNextAndMenuComesBack() throws {
    launchHome()
    moveToMenuRow(Copy.studios)
    press(.select)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0.hasPrefix(Fixture.showStudio) },
      "Studios opens on its first tile"
    )
    XCTAssertTrue(shows(startingWith: Fixture.filmStudio), "The film's studio has a tile too")
    attachScreenshot(named: "studios")

    press(.select)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0 == Copy.playSomething },
      "A studio's page opens on Play something"
    )
    attachScreenshot(named: "studio")
    XCTAssertTrue(
      waitForFocus(pressing: .right, tries: 4) { $0 == Copy.nextStudio + Fixture.filmStudio },
      "Right reaches the next studio"
    )
    press(.select)
    XCTAssertTrue(
      shows(Copy.previousStudio + Fixture.showStudio),
      "The next studio takes the first one's place"
    )
    XCTAssertTrue(
      waitForFocus(pressing: .down, tries: 4) { $0.hasPrefix(Fixture.film) },
      "Down reaches the studio's film"
    )
    attachScreenshot(named: "next-studio")

    // Under the film is the row of studios, each shown in this one's place from its top.
    XCTAssertTrue(
      waitForFocus(pressing: .down, tries: 2) {
        $0 == Fixture.showStudio || $0 == Fixture.filmStudio
      },
      "Down reaches the row of studios"
    )
    attachScreenshot(named: "studio-row")
    XCTAssertTrue(
      waitForFocus(pressing: .left, tries: 2) { $0 == Fixture.showStudio },
      "Left reaches the first of them"
    )
    press(.select)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0 == Copy.playSomething },
      "A studio chosen there opens on Play something"
    )
    XCTAssertTrue(
      shows(Copy.nextStudio + Fixture.filmStudio), "It takes the place of the one before")

    press(.menu)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0.hasPrefix(Fixture.showStudio) },
      "One Menu goes back to the wall, on the tile that was opened"
    )
    press(.menu)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0 == Copy.studios },
      "Menu goes back to Home, on the side menu's Studios"
    )
  }

  /// Requests, in the side menu, opens on its first heading, which opens the movies' own page
  /// instead of folding them. Going down that page reads its second page by itself, and Menu goes
  /// back to the heading. A movie that is out says every score it has on its card.
  func testARequestsHeadingOpensItsOwnPageWhichReadsOnByItself() throws {
    launchHome()
    moveToMenuRow(Copy.requests)
    press(.select)
    XCTAssertTrue(
      waitForFocus(timeout: 60) { $0 == Copy.seeAllMovies },
      "Requests opens on the heading over its movies"
    )
    attachScreenshot(named: "requests")

    press(.select)
    XCTAssertTrue(shows(Copy.hideRequested), "The heading opens the movies' own page")
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0.hasPrefix(Fixture.firstUpcoming) },
      "The page opens on its first movie"
    )
    attachScreenshot(named: "requests-movies")
    XCTAssertTrue(
      waitForFocus(pressing: .down, tries: 12) { label in
        Fixture.secondPage.contains { label.hasPrefix($0) }
      },
      "Down reaches movies that only the second page holds"
    )
    attachScreenshot(named: "requests-second-page")

    press(.menu)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0 == Copy.seeAllMovies },
      "Menu goes back to Requests, on the heading"
    )
    XCTAssertTrue(
      waitForFocus(pressing: .down, tries: 3) { $0.hasPrefix(Fixture.firstUpcoming) },
      "Down from the heading goes to its row"
    )
    XCTAssertTrue(
      waitForFocus(pressing: .right, tries: 4) {
        $0.hasPrefix(Fixture.scoredUpcoming) && $0.contains(Fixture.upcomingScores)
      },
      "Right along the row reaches the movie that is out, whose card says its scores"
    )
    attachScreenshot(named: "requests-scores")
  }

  /// The film's page marks it watched and takes the mark off again, the mark saying each time
  /// what it now is, and the film is left never started, as the fixture had it.
  func testMarksTheFilmWatchedAndTakesTheMarkOff() throws {
    launchHome()
    moveDownToTheFilm()
    press(.select)
    XCTAssertTrue(waitForTitlePage(), "The film's page opens on Play")

    // The marks stand in the status panel over Play. A run stopped part way can leave the mark on.
    XCTAssertTrue(focusTheMark(), "Up from Play reaches the Watched mark in the status panel")
    if focusedLabel() == Copy.watched {
      pressTheMark(untilItSays: Copy.markWatched)
    }

    pressTheMark(untilItSays: Copy.watched, "Pressed, the mark says the film is watched")
    attachScreenshot(named: "watched")

    pressTheMark(
      untilItSays: Copy.markWatched, "Pressed again, the mark offers to mark it once more")
    XCTAssertTrue(
      app.buttons[Copy.play].waitForExistence(timeout: 15),
      "Unmarked, the film is never started, so its page offers Play"
    )

    rateTheFilmAndTakeTheRatingBack()
    pressTheHeartOnAndOff()
  }

  /// The hero's Play plays the title it names: Menu leaves the player for Home, where the title
  /// is now under Continue watching, and its page offers to resume. A mark and its undoing then
  /// clear the spot.
  func testHeroPlayPlaysItsTitle() throws {
    launchHome()
    clearAnySavedSpot()

    let title = String((focusedLabel() ?? "").dropFirst(Copy.heroPlay.count))
    XCTAssertFalse(title.isEmpty, "The hero's Play names its title")
    XCTAssertFalse(app.staticTexts[Copy.continueWatching].exists, "Nothing is being watched yet")

    /*
     * Twenty seconds in, more than one ten-second save has landed and the controls have faded,
     * so a single Menu leaves the player. It was opened from Home, so that is where Menu lands,
     * the focus on the hero's Play again.
     */
    press(.select)
    sleep(20)
    attachScreenshot(named: "hero-playing")
    press(.menu)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0.hasPrefix(Copy.heroPlay) },
      "Menu leaves the player for Home, on the hero's Play"
    )
    XCTAssertTrue(
      app.staticTexts[Copy.continueWatching].waitForExistence(timeout: 30),
      "What the hero played is under Continue watching"
    )

    // Down from the hero now lands on the Continue watching card, the first of the first shelf.
    XCTAssertTrue(
      waitForFocus(pressing: .down, tries: 3) { self.isContinuing($0, title: title) },
      "The card under Continue watching is \(title)'s"
    )
    clearTheSpotOfTheFocusedCard()
  }

  /// Search, the side menu's first row, opens on its field: a word of a show's title shelves the
  /// show under the library holding it and nowhere else, a word nothing matches says so, and a
  /// director's name shelves the film they made.
  func testSearchFindsAShowAndNothingSaysSoAndADirectorFindsAFilm() throws {
    launchHome()
    moveToMenuRow(Copy.search)
    press(.select)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0 == Copy.searchField },
      "Select on Search opens the search with the remote on its field"
    )

    // Select on the field raises the TV's keyboard, which takes the keys as they are typed; the
    // search runs once the typing pauses.
    press(.select)
    XCTAssertTrue(
      app.keyboards.firstMatch.waitForExistence(timeout: 15), "Select on the field raises the keyboard")
    app.typeText("lantern")
    XCTAssertTrue(shows(Copy.seeAllInSeries), "The search shelves the show under the library holding it")
    XCTAssertFalse(
      element(matching: "label == %@", Copy.seeAllInFilms).exists,
      "No other library is shelved for the word"
    )
    attachScreenshot(named: "search-found")

    // The field is emptied a key at a time, as it was typed.
    app.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: 7))
    app.typeText("nowhere")
    XCTAssertTrue(shows(Copy.nothingMatches), "A word nothing matches says so")
    XCTAssertFalse(
      element(matching: "label == %@", Copy.seeAllInSeries).exists, "Nothing is shelved")

    app.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: 7))
    app.typeText("lana wachowski")
    XCTAssertTrue(shows(Copy.seeAllDirected), "A director's name shelves the film they made")
    attachScreenshot(named: "search-director")
  }

  /// Settings, in the side menu, opens on Account, and the focus landing on a section shows its
  /// settings beside the list, so Down the list shows each in turn. Right goes in to a section's
  /// rows and Left comes back to the list. Menu goes back to the row that opened it.
  func testSettingsShowsEachOfItsSections() throws {
    launchHome()
    moveToMenuRow(Copy.settings)
    press(.select)

    // The fixture has no accounts, so Account only signs out and Servers asks for a sign-in.
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0 == Copy.accountSection },
      "Settings opens on its first section"
    )
    XCTAssertTrue(shows(Copy.signOut), "Account holds Sign out")

    XCTAssertTrue(waitForFocus(pressing: .down, tries: 2) { $0 == Copy.appearanceSection })
    XCTAssertTrue(shows(startingWith: Copy.themeRow), "Appearance holds the theme")

    XCTAssertTrue(waitForFocus(pressing: .down, tries: 2) { $0 == Copy.playbackSection })
    XCTAssertTrue(shows(startingWith: Copy.videoQuality), "Playback holds the video quality")
    press(.right)
    XCTAssertTrue(
      waitForFocus(timeout: 10) { $0.hasPrefix(Copy.videoQuality) },
      "Right goes in to the section's first row"
    )
    press(.left)
    XCTAssertTrue(
      waitForFocus(timeout: 10) { $0 == Copy.playbackSection },
      "Left comes back to the section in the list"
    )

    XCTAssertTrue(waitForFocus(pressing: .down, tries: 2) { $0 == Copy.subtitlesSection })
    XCTAssertTrue(shows(startingWith: Copy.subtitleSize), "Subtitles holds their size")

    XCTAssertTrue(waitForFocus(pressing: .down, tries: 2) { $0 == Copy.audioSection })
    XCTAssertTrue(shows(startingWith: Copy.coverEqualizer), "Audio holds the cover's equalizer")

    XCTAssertTrue(waitForFocus(pressing: .down, tries: 2) { $0 == Copy.serversSection })
    XCTAssertTrue(shows(Copy.signInToAdd), "Servers says a sign-in keeps more of them")

    XCTAssertTrue(waitForFocus(pressing: .down, tries: 2) { $0 == Copy.requestsSection })
    XCTAssertTrue(shows(Copy.yourRequests), "Requests lists the viewer's own")

    XCTAssertTrue(waitForFocus(pressing: .down, tries: 2) { $0 == Copy.aboutSection })
    XCTAssertTrue(shows(startingWith: Copy.version), "About names the version")
    attachScreenshot(named: "settings")

    press(.menu)
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0 == Copy.settings },
      "Menu goes back to Home, on the side menu's Settings"
    )
  }

  // MARK: - Steps

  /// Opens Home afresh, which gives its opening focus to the hero's Play.
  private func launchHome() {
    app.launch()
    XCTAssertTrue(
      waitForFocus(timeout: 60) { $0.hasPrefix(Copy.heroPlay) },
      "Home opens on the hero's Play"
    )
  }

  /*
   * Moves the focus into the side menu and onto the row named `row`. The menu stands folded at
   * Home's left edge and its rows keep their names while folded: Left from wherever the focus
   * is on Home reaches one, Up walks to Search at the top, and Down to the row wanted.
   */
  private func moveToMenuRow(_ row: String) {
    XCTAssertTrue(
      waitForFocus(pressing: .left, tries: 8) {
        Copy.menuRows.contains($0) || $0.hasPrefix(Copy.themeRow)
      },
      "Left reaches the side menu"
    )
    XCTAssertTrue(
      waitForFocus(pressing: .up, tries: 10) { $0 == Copy.search },
      "Up walks the side menu to Search"
    )
    XCTAssertTrue(
      waitForFocus(pressing: .down, tries: 14) { $0 == row },
      "Down walks the side menu to \(row)"
    )
  }

  /// Where the player's line says the video is, in seconds: 12 of "0:12 of 1:00".
  private func playedSeconds() -> Int? {
    guard let value = element(matching: "label == %@", Copy.seek).value as? String,
      let time = value.components(separatedBy: " ").first
    else { return nil }
    let parts = time.components(separatedBy: ":").compactMap { Int($0) }
    return parts.isEmpty ? nil : parts.reduce(0) { $0 * 60 + $1 }
  }

  /// Down from the hero's buttons stops on its bar of titles, then can on the shelf's title row,
  /// before the film's card.
  private func moveDownToTheFilm() {
    XCTAssertTrue(
      waitForFocus(pressing: .down, tries: 3) { $0 == Fixture.film },
      "Down goes to the film's card"
    )
  }

  /// Whether the focus is on a title's page, on its Play or, with a spot saved, its Resume.
  private func waitForTitlePage() -> Bool {
    waitForFocus(timeout: 30) { $0 == Copy.play || $0.hasPrefix(Copy.resume) }
  }

  /// Whether the focus is on a show's or a season's page, on the episode it plays next.
  private func waitForEpisodesPage() -> Bool {
    waitForFocus(timeout: 30) { $0.hasPrefix(Copy.playEpisode) || $0.hasPrefix(Copy.resume) }
  }

  /*
   * Moves the focus to a title's Watched mark, whatever it reads now. An item's marks are the
   * cells of its status panel, over the row Play or Resume opens on: Up lands on the panel's
   * first cell, or the one the remote last left, and the mark stands a press or two along it.
   */
  private func focusTheMark() -> Bool {
    let isMark: (String) -> Bool = { $0 == Copy.markWatched || $0 == Copy.watched }
    if waitForFocus(timeout: 1, isMark) { return true }
    press(.up)
    if waitForFocus(pressing: .right, tries: 3, isMark) { return true }
    return waitForFocus(pressing: .left, tries: 3, isMark)
  }

  /*
   * From the Watched mark: Left reaches Your rating, the panel's first cell, and Select opens the
   * rating sheet with the remote on its figure, where Right twice raises it by two. Down reaches
   * Save rating, which closes the sheet with the cell saying the mark; opened again, the sheet
   * offers Remove rating beside it, which leaves the film with no rating, as the fixture had it.
   */
  private func rateTheFilmAndTakeTheRatingBack() {
    XCTAssertTrue(
      waitForFocus(pressing: .left, tries: 3) { $0.hasPrefix(Copy.yourRating) },
      "Left along the status panel reaches Your rating"
    )
    // A run stopped part way can leave the film rated.
    if focusedLabel() != Copy.noRating { removeTheRating() }

    press(.select)
    XCTAssertTrue(
      app.buttons[Copy.saveRating].waitForExistence(timeout: 10), "Select opens the rating sheet")
    XCTAssertFalse(
      app.buttons[Copy.removeRating].exists, "A film with no rating has none to remove")
    press(.right)
    press(.right)
    press(.down)
    XCTAssertTrue(
      waitForFocus(timeout: 10) { $0 == Copy.saveRating }, "Down from the figure is Save rating")
    press(.select)
    XCTAssertTrue(
      waitForFocus(timeout: 15) {
        $0.hasPrefix(Copy.yourRating) && $0.hasSuffix(Copy.outOf100)
      },
      "Saved, the cell says the mark out of 100"
    )
    attachScreenshot(named: "rated")

    removeTheRating()
  }

  /// From the focused Your rating cell of a rated title: opens the sheet and removes the rating.
  private func removeTheRating() {
    press(.select)
    XCTAssertTrue(
      app.buttons[Copy.removeRating].waitForExistence(timeout: 10),
      "A rated film's sheet offers Remove rating"
    )
    press(.down)
    XCTAssertTrue(
      waitForFocus(pressing: .right, tries: 2) { $0 == Copy.removeRating },
      "Remove rating stands beside Save rating"
    )
    press(.select)
    XCTAssertTrue(
      waitForFocus(timeout: 15) { $0 == Copy.noRating }, "Removed, the cell says No rating")
  }

  /// The focused element's value, which a mark's cell says its state in ("checkbox, unchecked").
  private func focusedValue() -> String? {
    let element = focusedElement()
    return element.exists ? element.value as? String : nil
  }

  /// Waits until the focused element's value passes `check`.
  private func waitForFocusedValue(timeout: TimeInterval, _ check: (String?) -> Bool) -> Bool {
    let deadline = Date().addingTimeInterval(timeout)
    while Date() < deadline {
      if check(focusedValue()) { return true }
      usleep(500_000)
    }
    print("The focused value was \(focusedValue() ?? "nothing")")
    return false
  }

  /*
   * From Your rating: Right reaches Favourite, the panel's last cell, whose value says whether it
   * is on. Pressed, the value changes, and pressed again it is back as it was found.
   */
  private func pressTheHeartOnAndOff() {
    XCTAssertTrue(
      waitForFocus(pressing: .right, tries: 3) { $0 == Copy.favourite },
      "Right along the status panel reaches Favourite"
    )
    let found = focusedValue()
    press(.select)
    XCTAssertTrue(
      waitForFocusedValue(timeout: 15) { $0 != found }, "Pressed, the heart's value changes")
    press(.select)
    XCTAssertTrue(
      waitForFocusedValue(timeout: 15) { $0 == found }, "Pressed again, it is as it was found")
  }

  /// Presses the focused mark and waits for it to say `label`, what the press made it.
  private func pressTheMark(untilItSays label: String, _ message: String = "") {
    press(.select)
    XCTAssertTrue(waitForFocus(timeout: 15) { $0 == label }, message)
  }

  /*
   * From a focused card whose title has a saved spot: its page opens offering to resume, a mark
   * clears the spot, and taking the mark off again leaves the title never started, with Play
   * where Resume stood.
   */
  private func clearTheSpotOfTheFocusedCard() {
    press(.select)
    XCTAssertTrue(waitForFocus(timeout: 30) { $0.hasPrefix(Copy.resume) })
    let timeLeft = app.descendants(matching: .any)[Ids.timeLeft]
    XCTAssertTrue(timeLeft.waitForExistence(timeout: 10), "Part way, the page says what is left")
    XCTAssertTrue(focusTheMark(), "The page has a Watched mark")
    pressTheMark(untilItSays: Copy.watched)
    pressTheMark(untilItSays: Copy.markWatched)
    XCTAssertTrue(app.buttons[Copy.play].waitForExistence(timeout: 15))
    XCTAssertFalse(timeLeft.exists, "Never started, nothing is left to say")
  }

  /// Whether a card's label is a title's under Continue watching: the film's own name, or a
  /// show's with its episode after it ("Lantern Bay, S1.E1, Low Tide").
  private func isContinuing(_ label: String, title: String) -> Bool {
    label == title || label.hasPrefix("\(title), ")
  }

  /*
   * A run stopped before its clean-up leaves a title under Continue watching, the first shelf
   * under the hero. Its spot is cleared and Home opened afresh, so a test that reads the shelf
   * starts with nothing in progress.
   */
  private func clearAnySavedSpot() {
    guard app.staticTexts[Copy.continueWatching].waitForExistence(timeout: 3) else { return }
    XCTAssertTrue(
      waitForFocus(pressing: .down, tries: 3) {
        self.isContinuing($0, title: Fixture.film) || self.isContinuing($0, title: Fixture.show)
      },
      "Down goes to the card under Continue watching"
    )
    clearTheSpotOfTheFocusedCard()
    launchHome()
  }
}
