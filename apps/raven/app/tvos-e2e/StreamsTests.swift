import XCTest

/// Who is streaming, on the Apple TV: the pill and the side menu's badge the owner sees, Streams
/// and its Stop, and none of it for a member. The fixture offers its account as the one or the
/// other, and the stream is a real one: this test reads the film as a second device would.
final class StreamsTests: AccountTestCase {
  private enum Stream {
    static let film = "Kestrel Point"
    static let home = "/api/home"
    /// A Mac's Safari, which the server names the stream's device from.
    static let userAgent =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15"
    static let device = "Mac, Safari 26"
    static let partial = 206
  }

  private enum Copy {
    static let heroPlay = "Play "
    static let pill = "1 person streaming. Open Streams"
    static let openStreams = "Open Streams"
    static let people = "1 person streaming"
    static let nobody = "Nobody is streaming right now"
    static let stop = "Stop \(Stream.film) on \(Stream.device)"
    static let home = "Home"
    static let search = "Search"
    static let libraries = "Libraries"
    static let streams = "Streams"
    static let streamsWithBadge = "Streams, 1 person streaming"
  }

  private struct Home: Decodable {
    struct Shelf: Decodable { let media: [Film]? }
    struct Film: Decodable {
      let id: Int
      let title: String
    }
    let shelves: [Shelf]
  }

  override func setUp() {
    continueAfterFailure = false
  }

  /// The pill appears without taking the remote, Up lands on it, it opens Streams on the
  /// stream's Stop, Menu gives the remote back to it, and once the stream is stopped, from the
  /// badged row of the side menu, all of it goes.
  func testTheOwnerSeesAStreamAndStopsIt() throws {
    signIn(isOwner: true)
    XCTAssertFalse(isSaying(Copy.openStreams), "Nobody is streaming yet")

    try startStream()
    XCTAssertTrue(shows(Copy.pill), "The pill says that someone is streaming")
    XCTAssertTrue(
      focusedLabel()?.hasPrefix(Copy.heroPlay) == true, "The pill leaves the remote where it was")
    attachScreenshot(named: "pill")

    XCTAssertTrue(
      waitForFocus(pressing: .up, tries: 3) { $0 == Copy.pill }, "Up from the hero lands on the pill")
    press(.select)
    XCTAssertTrue(waitForFocus(timeout: 30) { $0 == Copy.stop }, "Streams opens on the stream's Stop")
    try startStream()
    XCTAssertTrue(shows(Copy.people), "The heading says how many")
    XCTAssertTrue(shows(Stream.device), "The card says who watches")
    attachScreenshot(named: "streams")

    press(.menu)
    XCTAssertTrue(waitForFocus(timeout: 15) { $0 == Copy.pill }, "Menu goes back to the pill")

    try startStream()
    moveToStreams()
    attachScreenshot(named: "badge")
    press(.select)
    XCTAssertTrue(waitForFocus(timeout: 30) { $0 == Copy.stop }, "The row opens Streams too")
    // Read again right before the press and given ten seconds, well inside the thirty a quiet
    // stream lasts, so only Stop can have ended it.
    try startStream()
    press(.select)
    XCTAssertTrue(shows(Copy.nobody, timeout: 10), "Stop ends the stream")
    XCTAssertTrue(
      waitForFocus(timeout: 10) { $0 == Copy.home }, "The remote moves to Home as the card goes")

    press(.menu)
    XCTAssertTrue(
      waitForFocus(timeout: 15) { $0 == Copy.streams }, "Menu goes back to the row, its badge gone")
    XCTAssertFalse(isSaying(Copy.openStreams), "The pill has gone with the stream")
  }

  /// A member is shown no pill and no Streams, whoever is streaming.
  func testAMemberIsToldNothing() throws {
    signIn(isOwner: false)
    try startStream()
    // The owner's app asks every ten seconds, so a member's is given longer than that to show one.
    sleep(15)
    XCTAssertFalse(isSaying(Copy.openStreams), "A member has no pill")
    moveToTheMenu()
    XCTAssertTrue(shows(Copy.libraries), "The side menu is drawn")
    XCTAssertFalse(isSaying(Copy.streams), "A member's side menu has no Streams")
  }

  // MARK: - Steps

  /// Whether anything on screen says `words` in its name, now.
  private func isSaying(_ words: String) -> Bool {
    element(matching: "label CONTAINS %@", words).exists
  }

  /// Left from wherever the focus is on Home reaches the side menu, and Up its first row.
  private func moveToTheMenu() {
    press(.down)
    (0..<8).forEach { _ in press(.left) }
    XCTAssertTrue(
      waitForFocus(pressing: .up, tries: 10) { $0 == Copy.search }, "Up walks the menu to Search")
  }

  private func moveToStreams() {
    moveToTheMenu()
    XCTAssertTrue(
      waitForFocus(pressing: .down, tries: 14) { $0 == Copy.streamsWithBadge },
      "Down walks the menu to Streams, which wears the number"
    )
  }

  /// Reads the film's first bytes, as a player on another device would. The server counts the
  /// stream live for 30 seconds after, and reading again keeps the same one going.
  private func startStream() throws {
    let answered = read(Stream.home)
    let home = try JSONDecoder().decode(Home.self, from: XCTUnwrap(answered.data))
    let film = try XCTUnwrap(
      home.shelves.flatMap { $0.media ?? [] }.first { $0.title == Stream.film },
      "Home has the fixture's film")
    XCTAssertEqual(
      read("/api/media/\(film.id)/file", isPart: true).status, Stream.partial,
      "The fixture streams the film")
  }

  private func read(_ path: String, isPart: Bool = false) -> Answer {
    guard let url = URL(string: AccountFixture.origin + path) else {
      XCTFail("\(path) is no address")
      return Answer()
    }
    var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData)
    request.setValue(Stream.userAgent, forHTTPHeaderField: "User-Agent")
    if isPart { request.setValue("bytes=0-1", forHTTPHeaderField: "Range") }
    return ask(request)
  }
}
