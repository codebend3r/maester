import XCTest

/// `@raven/server`'s stand-in Supabase project as a suite asks it (`e2e/fixtureAccounts.ts`).
enum AccountFixture {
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
  /// Offers the account as the owner's, who manages the server.
  static let ownerParam = "owner"
  static let ownerOffer = "true"
}

/// What the tests that sign the Apple TV in share: the stand-in's own routes, Settings' Account
/// tab, and a TV left signed out and a fixture left accountless however a test ends.
class AccountTestCase: RemoteTestCase {
  private enum Links {
    static let signIn = "raven://sign-in"
    static let settings = "raven://settings"
  }

  private enum Copy {
    /// The hero's Play says the title it plays: "Play Kestrel Point".
    static let heroPlay = "Play "
    /// The code is read out a letter at a time: "Code B C D F G H J K".
    static let codeLabel = "Code "
    static let playbackTab = "Playback"
    static let accountTab = "Account"
    static let signOut = "Sign out"
  }

  /// What a request's answer is kept in until the test, waiting on it, reads it.
  final class Answer: @unchecked Sendable {
    var data: Data?
    var status = 0
  }

  /// Whether the TV may hold the account: from the approval until Sign out has taken it off.
  var mayBeSignedIn = false

  override func tearDown() {
    signOutIfSignedIn()
    post(AccountFixture.reset)
  }

  // MARK: - Steps

  /// The code the sign-in screen shows, waiting for it to be drawn.
  func shownCode() -> String {
    XCTAssertTrue(shows(startingWith: Copy.codeLabel), "The sign-in screen shows a code")
    let spoken = element(matching: "label BEGINSWITH %@", Copy.codeLabel).label
    return String(spoken.dropFirst(Copy.codeLabel.count).filter { $0 != " " })
  }

  /// Approves the code the TV shows as the fixture's account, as its phone would.
  func approve(_ code: String) {
    mayBeSignedIn = true
    let approval = post(
      AccountFixture.approve, query: [URLQueryItem(name: AccountFixture.codeParam, value: code)])
    XCTAssertEqual(
      approval?[AccountFixture.isApproved] as? Bool, true, "The stand-in approved the code \(code)")
  }

  /// Opens the app afresh and signs the TV in as the fixture's account, the owner's where
  /// `isOwner`, ending on Home's Play.
  func signIn(isOwner: Bool) {
    let owner = URLQueryItem(name: AccountFixture.ownerParam, value: AccountFixture.ownerOffer)
    post(AccountFixture.offer, query: isOwner ? [owner] : [])
    app.terminate()
    app.launch()
    XCTAssertTrue(
      waitForFocus(timeout: 60) { $0.hasPrefix(Copy.heroPlay) },
      "The accountless build opens on Home"
    )
    open(Links.signIn)
    approve(shownCode())
    XCTAssertTrue(
      waitForFocus(timeout: 30) { $0.hasPrefix(Copy.heroPlay) }, "The approved TV lands on Home")
  }

  /// Opens Settings by its link and moves along its tabs to Account.
  func openAccountSettings() -> Bool {
    open(Links.settings)
    guard waitForFocus(timeout: 30, { $0 == Copy.playbackTab }) else { return false }
    return waitForFocus(pressing: .right, tries: 5) { $0 == Copy.accountTab }
  }

  /// From Account's tab, moves down to Sign out and presses it; true once the account has gone.
  func signOut() -> Bool {
    guard waitForFocus(pressing: .down, tries: 8, { $0 == Copy.signOut }) else { return false }
    press(.select)
    let deadline = Date().addingTimeInterval(15)
    while Date() < deadline, app.staticTexts[AccountFixture.email].exists { usleep(500_000) }
    mayBeSignedIn = app.staticTexts[AccountFixture.email].exists
    return !mayBeSignedIn
  }

  /// Signs the TV out when a test stopped while it was signed in; a TV with no account is left alone.
  private func signOutIfSignedIn() {
    guard mayBeSignedIn, app.state == .runningForeground, openAccountSettings() else { return }
    guard shows(AccountFixture.email, timeout: 5) else { return }
    _ = signOut()
  }

  /// Asks the fixture's stand-in, as the suite, and waits for what it answers.
  @discardableResult
  func post(_ path: String, query: [URLQueryItem] = []) -> [String: Any]? {
    var address = URLComponents(string: AccountFixture.origin + path)
    if !query.isEmpty { address?.queryItems = query }
    guard let url = address?.url else {
      XCTFail("\(path) is no address")
      return nil
    }
    var request = URLRequest(url: url)
    request.httpMethod = "POST"
    return ask(request).data.flatMap { try? JSONSerialization.jsonObject(with: $0) }
      as? [String: Any]
  }

  /// Sends a request to the fixture and waits for its answer.
  func ask(_ request: URLRequest) -> Answer {
    let answer = Answer()
    let answered = DispatchSemaphore(value: 0)
    URLSession.shared.dataTask(with: request) { data, response, _ in
      answer.data = data
      answer.status = (response as? HTTPURLResponse)?.statusCode ?? 0
      answered.signal()
    }.resume()
    XCTAssertEqual(
      answered.wait(timeout: .now() + 15), .success,
      "The fixture answered \(request.url?.path ?? "")")
    return answer
  }
}
