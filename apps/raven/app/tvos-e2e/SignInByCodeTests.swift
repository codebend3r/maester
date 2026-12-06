import XCTest

/// Signing in on the Apple TV by the code its sign-in screen shows, against `@raven/server`'s
/// `serve:fixture` on the loopback. The fixture and the build are accountless until the fixture's
/// stand-in Supabase project is asked to offer its account (`e2e/fixtureAccounts.ts`): the build
/// then still opens on Home, so sign-in is opened by its link, and the test approves the code
/// the screen shows as a signed-in phone would, through the stand-in's own route.
final class SignInByCodeTests: RemoteTestCase {
  private enum Fixture {
    /// Where the fixture listens: the build's own server, unless `RAVEN_FIXTURE_ORIGIN` names
    /// another (`TEST_RUNNER_RAVEN_FIXTURE_ORIGIN` to `xcodebuild test`), for a build made against one.
    static let origin =
      ProcessInfo.processInfo.environment["RAVEN_FIXTURE_ORIGIN"] ?? "http://127.0.0.1:8490"
    /// The stand-in's routes for a suite, `FIXTURE_SERVER.accounts.paths` in `@raven/core`.
    static let offer = "/e2e/accounts/offer"
    static let reset = "/e2e/accounts/reset"
    static let approve = "/e2e/accounts/approve"
    static let codeParam = "code"
    static let isApproved = "isApproved"
    /// The account the stand-in approves as.
    static let email = "friend@maester.test"
  }

  private enum Links {
    static let signIn = "raven://sign-in"
    static let settings = "raven://settings"
  }

  private enum Copy {
    /// The hero's Play says the title it plays: "Play Kestrel Point".
    static let heroPlay = "Play "
    static let signInTitle = "Sign in to continue"
    static let scanTitle = "Scan to sign in"
    static let qrCode = "QR code that opens the approve page on your phone"
    /// The address to type instead: "Or open 127.0.0.1:8490/link and enter".
    static let orOpen = "Or open "
    static let andEnter = "/link and enter"
    /// The code is read out a letter at a time: "Code B C D F G H J K".
    static let codeLabel = "Code "
    static let playbackTab = "Playback"
    static let accountTab = "Account"
    static let signOut = "Sign out"
  }

  /// The letters a code is made of, and how many: eight consonants.
  private enum Code {
    static let letters = Set("BCDFGHJKLMNPQRSTVWXZ")
    static let length = 8
  }

  /// What a request's answer is kept in until the test, waiting on it, reads it.
  private final class Answer: @unchecked Sendable {
    var fields: [String: Any]?
  }

  /// Whether the TV may hold the account: from the approval until Sign out has taken it off.
  private var mayBeSignedIn = false

  override func setUp() {
    continueAfterFailure = false
    post(Fixture.offer)
  }

  /// However the test ends, the TV is signed out and the fixture accountless again, as the
  /// tests that run after it expect.
  override func tearDown() {
    signOutIfSignedIn()
    post(Fixture.reset)
  }

  /// The sign-in screen shows a code as a QR code and in letters, waits while nobody approves
  /// it, and once a phone does, lands on Home signed in as that phone's account.
  func testACodeApprovedOnAPhoneSignsTheTVIn() throws {
    app.terminate()
    app.launch()
    XCTAssertTrue(
      waitForFocus(timeout: 60) { $0.hasPrefix(Copy.heroPlay) },
      "The accountless build opens on Home"
    )

    open(Links.signIn)
    XCTAssertTrue(shows(Copy.scanTitle), "Sign-in offers a code to scan")
    XCTAssertTrue(shows(Copy.signInTitle), "The form stands beside the code")
    XCTAssertTrue(shows(Copy.qrCode), "The code is drawn as a QR code")
    let address = element(
      matching: "label BEGINSWITH %@ AND label ENDSWITH %@", Copy.orOpen, Copy.andEnter)
    XCTAssertTrue(address.exists, "The approve page's address is written out")

    let spoken = element(matching: "label BEGINSWITH %@", Copy.codeLabel).label
    let code = String(spoken.dropFirst(Copy.codeLabel.count).filter { $0 != " " })
    XCTAssertEqual(code.count, Code.length, "The code has eight letters; the screen said \(spoken)")
    XCTAssertTrue(code.allSatisfy(Code.letters.contains), "The code is all consonants: \(code)")
    attachScreenshot(named: "code")

    // Nobody has approved the code, so the TV stays on its sign-in screen past an ask or two.
    sleep(5)
    XCTAssertTrue(shows(Copy.scanTitle, timeout: 1), "An unapproved code signs nobody in")

    // A phone approves the very code the screen shows, as the fixture's account.
    mayBeSignedIn = true
    let approval = post(Fixture.approve, query: [URLQueryItem(name: Fixture.codeParam, value: code)])
    XCTAssertEqual(
      approval?[Fixture.isApproved] as? Bool, true, "The stand-in approved the code \(code)")

    // The TV's next ask is handed the account's session, and it lands on Home with nothing typed.
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0.hasPrefix(Copy.heroPlay) },
      "The approved TV lands on Home"
    )
    XCTAssertFalse(app.staticTexts[Copy.scanTitle].exists, "Sign-in has gone")

    // Settings' Account names who the TV signed in as, and Sign out leaves it as it was found.
    XCTAssertTrue(openAccountSettings(), "Settings opens on Account")
    XCTAssertTrue(shows(Fixture.email), "The TV is signed in as the account that approved it")
    attachScreenshot(named: "signed-in")
    XCTAssertTrue(signOut(), "Sign out takes the account off the TV")
  }

  // MARK: - Steps

  /// Opens Settings by its link and moves along its tabs to Account.
  private func openAccountSettings() -> Bool {
    open(Links.settings)
    guard waitForFocus(timeout: 30, { $0 == Copy.playbackTab }) else { return false }
    return waitForFocus(pressing: .right, tries: 5) { $0 == Copy.accountTab }
  }

  /// From Account's tab, moves down to Sign out and presses it; true once the account has gone.
  private func signOut() -> Bool {
    guard waitForFocus(pressing: .down, tries: 8, { $0 == Copy.signOut }) else { return false }
    press(.select)
    let deadline = Date().addingTimeInterval(15)
    while Date() < deadline, app.staticTexts[Fixture.email].exists { usleep(500_000) }
    mayBeSignedIn = app.staticTexts[Fixture.email].exists
    return !mayBeSignedIn
  }

  /// Signs the TV out when a test stopped while it was signed in; a TV with no account is left alone.
  private func signOutIfSignedIn() {
    guard mayBeSignedIn, app.state == .runningForeground, openAccountSettings() else { return }
    guard shows(Fixture.email, timeout: 5) else { return }
    _ = signOut()
  }

  /// Asks the fixture's stand-in, as the suite, and waits for what it answers.
  @discardableResult
  private func post(_ path: String, query: [URLQueryItem] = []) -> [String: Any]? {
    var address = URLComponents(string: Fixture.origin + path)
    if !query.isEmpty { address?.queryItems = query }
    guard let url = address?.url else {
      XCTFail("\(path) is no address")
      return nil
    }
    var request = URLRequest(url: url)
    request.httpMethod = "POST"
    let answer = Answer()
    let answered = DispatchSemaphore(value: 0)
    URLSession.shared.dataTask(with: request) { data, _, _ in
      answer.fields = data.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]
      answered.signal()
    }.resume()
    XCTAssertEqual(answered.wait(timeout: .now() + 15), .success, "The fixture answered \(path)")
    return answer.fields
  }
}
